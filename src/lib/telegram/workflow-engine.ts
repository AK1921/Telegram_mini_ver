import prisma from "../prisma";
import { ITelegramProvider, InlineKeyboardButton } from "./types";

export interface WorkflowNode {
  id: string;
  type?: string;
  title?: string;
  action?: string;
  condition?: string;
  data?: {
    text?: string;
    message?: string;
    pdfUrl?: string;
    saveField?: string;
    webhookUrl?: string;
    nextNodeId?: string;
    buttons?: Array<string | { id?: string; label?: string; text?: string; targetNodeId?: string }>;
  };
}

export function validateWorkflowGraph(nodes: WorkflowNode[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Array.isArray(nodes) || nodes.length === 0) {
    errors.push("Workflow must contain at least one node before publishing.");
    return { valid: false, errors };
  }

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const label = n.title || `Node ${i + 1}`;
    const text = (n.data?.text || n.data?.message || "").trim();
    const nType = (n.type || "message").toLowerCase();

    if (["message", "buttons", "input", "confirmation"].includes(nType) && !text) {
      errors.push(`"${label}" is missing message text.`);
    }
    if (nType === "buttons" && (!Array.isArray(n.data?.buttons) || n.data!.buttons!.length === 0)) {
      errors.push(`"${label}" (Buttons node) must have at least one button.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

async function logStep(
  organizationId: string,
  contactId: string,
  flowId: string,
  nodeId: string,
  action: string,
  details: Record<string, any> = {}
) {
  await prisma.workflowExecutionLog
    .create({
      data: {
        organizationId,
        contactId,
        flowId,
        nodeId,
        action,
        detailsJson: JSON.stringify(details),
      },
    })
    .catch(() => {});
}

function interpolate(template: string, vars: Record<string, any>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? ""));
}

/**
 * Stateful multi-step workflow execution for published ChatbotFlows.
 */
export async function executeStatefulWorkflow(params: {
  organizationId: string;
  contact: any;
  chatId: string;
  inboundText: string;
  provider: ITelegramProvider;
}): Promise<{ handled: boolean; replyText?: string; telegramMessageId?: string }> {
  const { organizationId, contact, chatId, inboundText, provider } = params;
  const clean = inboundText.trim();
  const lower = clean.toLowerCase();

  // Global cancel / restart commands
  if (clean === "wf_cancel" || lower === "/cancel") {
    await prisma.subscriberWorkflowState
      .updateMany({
        where: { organizationId, contactId: contact.id, status: "ACTIVE" },
        data: { status: "CANCELLED" },
      })
      .catch(() => {});
    const text = "❌ Workflow cancelled. Send /start anytime to begin again.";
    const res = await provider.sendMessage({ chatId, text });
    return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
  }

  // Load active subscriber state if any
  let state = await prisma.subscriberWorkflowState.findUnique({
    where: { organizationId_contactId: { organizationId, contactId: contact.id } },
  });

  // Load published flows (excluding ACTIVE_BOT_MODE)
  const flows = await prisma.chatbotFlow.findMany({
    where: { organizationId, isPublished: true, triggerType: { not: "ACTIVE_BOT_MODE" } },
    orderBy: { updatedAt: "desc" },
  });
  if (flows.length === 0) return { handled: false };

  let activeFlow = state && state.status === "ACTIVE" ? flows.find((f) => f.id === state!.flowId) : null;

  // Trigger a new flow on /start or keyword if no active flow (or /start resets)
  if (!activeFlow || lower === "/start" || lower.startsWith("/start ")) {
    const matched = flows.find((f) => {
      if (f.triggerType === "WELCOME" && (lower === "/start" || lower.startsWith("/start "))) return true;
      if (f.triggerType === "KEYWORD" && f.triggerKeyword) {
        return f.triggerKeyword
          .split(",")
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
          .some((kw) => lower === kw || lower.startsWith(`${kw} `));
      }
      return false;
    });
    if (!matched) return { handled: false };
    activeFlow = matched;

    let nodes: WorkflowNode[] = [];
    try {
      nodes = JSON.parse(activeFlow.nodesJson || "[]");
    } catch {}
    if (nodes.length <= 1) return { handled: false }; // Let single-node legacy handler run as before

    const firstNode = nodes[0];
    state = await prisma.subscriberWorkflowState.upsert({
      where: { organizationId_contactId: { organizationId, contactId: contact.id } },
      update: { flowId: activeFlow.id, currentNodeId: firstNode.id, variablesJson: "{}", status: "ACTIVE" },
      create: {
        organizationId,
        contactId: contact.id,
        flowId: activeFlow.id,
        currentNodeId: firstNode.id,
        variablesJson: "{}",
        status: "ACTIVE",
      },
    });

    return await dispatchNode(organizationId, contact, chatId, activeFlow.id, nodes, 0, {}, provider);
  }

  // Advance existing active multi-step workflow
  let nodes: WorkflowNode[] = [];
  try {
    nodes = JSON.parse(activeFlow.nodesJson || "[]");
  } catch {}
  if (nodes.length === 0) return { handled: false };

  let vars: Record<string, any> = {};
  try {
    vars = JSON.parse(state!.variablesJson || "{}");
  } catch {}

  const currentIdx = Math.max(0, nodes.findIndex((n) => n.id === state!.currentNodeId));
  const currentNode = nodes[currentIdx];

  // Handle Back button
  if (clean === "wf_back") {
    const prevIdx = Math.max(0, currentIdx - 1);
    return await dispatchNode(organizationId, contact, chatId, activeFlow.id, nodes, prevIdx, vars, provider);
  }

  // Save user input or button selection into variables
  if (clean.startsWith("wf_btn:")) {
    const [, , , btnLabel] = clean.split(":");
    const field = currentNode?.data?.saveField || `step_${currentIdx + 1}`;
    vars[field] = btnLabel || clean;
  } else if (currentNode?.type === "input" || currentNode?.data?.saveField) {
    const field = currentNode?.data?.saveField || `step_${currentIdx + 1}`;
    vars[field] = clean;
  }

  const nextIdx = currentIdx + 1;
  if (nextIdx >= nodes.length) {
    await prisma.subscriberWorkflowState.update({
      where: { id: state!.id },
      data: { variablesJson: JSON.stringify(vars), status: "COMPLETED" },
    });
    await logStep(organizationId, contact.id, activeFlow.id, currentNode?.id || "end", "WORKFLOW_COMPLETED", vars);
    const text = "✅ Thank you! Your responses have been recorded.";
    const res = await provider.sendMessage({ chatId, text });
    return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
  }

  return await dispatchNode(organizationId, contact, chatId, activeFlow.id, nodes, nextIdx, vars, provider);
}

async function dispatchNode(
  organizationId: string,
  contact: any,
  chatId: string,
  flowId: string,
  nodes: WorkflowNode[],
  idx: number,
  vars: Record<string, any>,
  provider: ITelegramProvider
): Promise<{ handled: boolean; replyText?: string; telegramMessageId?: string }> {
  const node = nodes[idx];
  const isLast = idx >= nodes.length - 1;

  await prisma.subscriberWorkflowState.update({
    where: { organizationId_contactId: { organizationId, contactId: contact.id } },
    data: {
      currentNodeId: node.id,
      variablesJson: JSON.stringify(vars),
      status: isLast && node.type !== "input" ? "COMPLETED" : "ACTIVE",
    },
  });

  await logStep(organizationId, contact.id, flowId, node.id, `EXECUTE_${(node.type || "MESSAGE").toUpperCase()}`, vars);

  const rawText = node.data?.text || node.data?.message || node.title || "Continuing workflow...";
  const text = interpolate(rawText, vars);

  const buttons: InlineKeyboardButton[][] = [];
  if (Array.isArray(node.data?.buttons) && node.data!.buttons!.length > 0) {
    for (let i = 0; i < node.data!.buttons!.length; i++) {
      const b = node.data!.buttons![i];
      const label = typeof b === "string" ? b : b.label || b.text || `Option ${i + 1}`;
      buttons.push([{ text: label, callback_data: `wf_btn:${flowId}:${node.id}:${label.slice(0, 30)}` }]);
    }
  }
  if (!isLast) {
    const navRow: InlineKeyboardButton[] = [];
    if (idx > 0) navRow.push({ text: "⬅️ Back", callback_data: "wf_back" });
    navRow.push({ text: "❌ Cancel", callback_data: "wf_cancel" });
    buttons.push(navRow);
  }

  const res = await provider.sendMessage({
    chatId,
    text,
    parseMode: "HTML",
    buttons: buttons.length > 0 ? buttons : undefined,
  });

  return { handled: true, replyText: text, telegramMessageId: res.telegramMessageId };
}
