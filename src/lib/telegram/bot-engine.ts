import prisma from "../prisma";
import { getTelegramProvider } from "./provider-factory";
import { InlineKeyboardButton, TelegramUpdate } from "./types";

interface FlowNode {
  id: string;
  type?: string;
  title?: string;
  data?: {
    label?: string;
    message?: string;
    text?: string;
    buttons?: Array<string | { id?: string; label?: string; text?: string }>;
  };
}

/**
 * Processes an incoming Telegram Update (message or callback_query):
 * 1. Upserts Telegram Contact & Conversation
 * 2. Stores the INBOUND Message
 * 3. Matches published ChatbotFlow rules (/start, commands, keywords, button callbacks)
 * 4. Dispatches automated reply via TelegramProvider and logs OUTBOUND Message
 */
export async function processTelegramUpdate(
  organizationId: string,
  update: TelegramUpdate
): Promise<{ handled: boolean; conversationId?: string; replySent?: boolean }> {
  const provider = await getTelegramProvider(organizationId);

  let chatId = "";
  let username: string | undefined;
  let displayName = "Telegram User";
  let inboundText = "";
  let inboundType: "TEXT" | "DOCUMENT" | "IMAGE" | "BUTTON_REPLY" = "TEXT";
  let telegramMessageId: string | undefined;
  let fileName: string | undefined;
  let mimeType: string | undefined;

  if (update.callback_query) {
    const cq = update.callback_query;
    chatId = String(cq.message?.chat.id || cq.from.id);
    username = cq.from.username;
    displayName = [cq.from.first_name, cq.from.last_name].filter(Boolean).join(" ") || username || `User ${chatId}`;
    inboundText = cq.data || "";
    inboundType = "BUTTON_REPLY";
    telegramMessageId = cq.message ? String(cq.message.message_id) : undefined;
    await provider.answerCallbackQuery(cq.id);
  } else if (update.message) {
    const msg = update.message;
    chatId = String(msg.chat.id);
    username = msg.from?.username || msg.chat.username;
    displayName =
      msg.chat.title ||
      [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") ||
      username ||
      `Chat ${chatId}`;
    telegramMessageId = String(msg.message_id);

    if (msg.document) {
      inboundType = "DOCUMENT";
      fileName = msg.document.file_name || "document";
      mimeType = msg.document.mime_type;
      inboundText = msg.caption || `[Document: ${fileName}]`;
    } else if (msg.photo && msg.photo.length > 0) {
      inboundType = "IMAGE";
      inboundText = msg.caption || "[Photo]";
    } else {
      inboundText = msg.text || "";
    }
  } else {
    return { handled: false };
  }

  if (!chatId) return { handled: false };

  const normalizedKey = `tg:${chatId}`;

  // Support deep-link invite: /start link_<contactId>
  let linkedContactId: string | null = null;
  if (inboundText.startsWith("/start link_")) {
    linkedContactId = inboundText.replace("/start link_", "").trim();
  }

  // 1. Find or create Contact by linkedContactId, telegramChatId, or phoneNumber key
  let contact = linkedContactId
    ? await prisma.contact.findFirst({ where: { id: linkedContactId, organizationId } })
    : null;

  if (!contact) {
    contact = await prisma.contact.findFirst({
      where: {
        organizationId,
        OR: [{ telegramChatId: chatId }, { phoneNumber: normalizedKey }],
      },
    });
  }

  if (!contact) {
    contact = await prisma.contact.create({
      data: {
        organizationId,
        phoneNumber: normalizedKey,
        telegramChatId: chatId,
        telegramUsername: username || null,
        channel: "TELEGRAM",
        name: displayName,
        optInStatus: "OPTED_IN",
      },
    });
  } else if (contact.telegramChatId !== chatId || (username && contact.telegramUsername !== username)) {
    contact = await prisma.contact.update({
      where: { id: contact.id },
      data: {
        telegramChatId: chatId,
        telegramUsername: username || contact.telegramUsername,
        channel: "TELEGRAM",
        optInStatus: "OPTED_IN",
      },
    });
  }

  // 2. Upsert Conversation
  const now = new Date();
  const conversation = await prisma.conversation.upsert({
    where: {
      organizationId_contactId: {
        organizationId,
        contactId: contact.id,
      },
    },
    update: {
      lastMessageAt: now,
      lastInboundAt: now,
      status: "OPEN",
      unreadCount: { increment: 1 },
    },
    create: {
      organizationId,
      contactId: contact.id,
      status: "OPEN",
      lastMessageAt: now,
      lastInboundAt: now,
      unreadCount: 1,
    },
  });

  // 3. Save INBOUND Message
  await prisma.message.create({
    data: {
      organizationId,
      conversationId: conversation.id,
      contactId: contact.id,
      direction: "INBOUND",
      type: inboundType,
      body: inboundText || "(empty message)",
      telegramMessageId,
      fileName,
      mimeType,
      status: "READ",
      isInside24hWindow: true,
    },
  });

  // 4. Evaluate Chatbot Flows
  const replySent = await runChatbotForInbound(organizationId, contact.id, conversation.id, chatId, inboundText, provider);

  return { handled: true, conversationId: conversation.id, replySent };
}

async function runChatbotForInbound(
  organizationId: string,
  contactId: string,
  conversationId: string,
  chatId: string,
  inboundText: string,
  provider: Awaited<ReturnType<typeof getTelegramProvider>>
): Promise<boolean> {
  const cleanText = inboundText.trim();
  if (!cleanText) return false;

  const lower = cleanText.toLowerCase();
  const flows = await prisma.chatbotFlow.findMany({
    where: { organizationId, isPublished: true },
    orderBy: { updatedAt: "desc" },
  });

  let matchedFlow = flows.find((f) => {
    if (f.triggerType === "WELCOME" && (lower === "/start" || lower.startsWith("/start ") || lower === "start")) return true;
    if (f.triggerType === "KEYWORD" && f.triggerKeyword) {
      const keywords = f.triggerKeyword
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      return keywords.some((kw) => lower === kw || lower.startsWith(`${kw} `) || lower.includes(kw));
    }
    return false;
  });

  if (!matchedFlow && lower === "/help") {
    const helpRes = await provider.sendMessage({
      chatId,
      text: "Available commands:\n/start - Start conversation\n/help - Show help menu",
    });
    if (helpRes.success) {
      await prisma.message.create({
        data: {
          organizationId,
          conversationId,
          contactId,
          direction: "OUTBOUND",
          type: "TEXT",
          body: "Available commands:\n/start - Start conversation\n/help - Show help menu",
          telegramMessageId: helpRes.telegramMessageId,
          status: "DELIVERED",
        },
      });
    }
    return helpRes.success;
  }

  if (!matchedFlow) {
    matchedFlow = flows.find((f) => f.triggerType === "DEFAULT_FALLBACK");
  }

  if (!matchedFlow) return false;

  let nodes: FlowNode[] = [];
  try {
    nodes = JSON.parse(matchedFlow.nodesJson || "[]");
  } catch {
    nodes = [];
  }

  // Collect message & button nodes (skip trigger/handoff)
  const contentNodes = nodes.filter(
    (n) => n.type !== "trigger" && (n.data?.text || n.data?.message)
  );
  const textParts = contentNodes
    .map((n) => n.data?.text || n.data?.message || "")
    .filter(Boolean);
  const replyText =
    textParts.join("\n\n") || `Hello! Your Telegram bot is connected and running "${matchedFlow.name}".`;

  const buttonsNode = nodes.find(
    (n) => Array.isArray(n.data?.buttons) && n.data.buttons.length > 0
  );
  const buttons: InlineKeyboardButton[][] = [];
  if (buttonsNode?.data?.buttons) {
    const row = buttonsNode.data.buttons
      .map((b) => {
        if (typeof b === "string") {
          return { text: b, callback_data: b.slice(0, 64) };
        }
        const label = String(b.label || b.text || "");
        return label ? { text: label, callback_data: String(b.id || label).slice(0, 64) } : null;
      })
      .filter((b): b is { text: string; callback_data: string } => Boolean(b));
    if (row.length > 0) buttons.push(row);
  }

  const sendResult = await provider.sendMessage({
    chatId,
    text: replyText,
    buttons: buttons.length > 0 ? buttons : undefined,
  });

  await prisma.message.create({
    data: {
      organizationId,
      conversationId,
      contactId,
      direction: "OUTBOUND",
      type: buttons.length > 0 ? "INTERACTIVE" : "TEXT",
      body: replyText,
      telegramMessageId: sendResult.telegramMessageId,
      status: sendResult.success ? "DELIVERED" : "FAILED",
      errorCode: sendResult.errorCode,
      errorReason: sendResult.errorReason,
    },
  });

  return sendResult.success;
}

