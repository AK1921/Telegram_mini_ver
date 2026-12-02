import prisma from "../prisma";
import { getTelegramProvider } from "./provider-factory";
import { InlineKeyboardButton, TelegramUpdate } from "./types";
import { handleSpecializedBotMode } from "./specialized-bots";
import { executeStatefulWorkflow } from "./workflow-engine";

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

    if (msg.contact?.phone_number) {
      inboundText = `[Shared Phone: ${msg.contact.phone_number}]`;
    } else if (msg.document) {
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

  // Support deep-link invite: /start link_<contactId_or_inviteToken>
  let linkedContactId: string | null = null;
  if (inboundText.startsWith("/start link_")) {
    linkedContactId = inboundText.replace("/start link_", "").trim();
  }

  // 1. Find or create Contact by linkedContactId / inviteToken, telegramChatId, or phoneNumber key
  let contact = linkedContactId
    ? await prisma.contact.findFirst({
        where: {
          organizationId,
          OR: [{ id: linkedContactId }, { inviteToken: linkedContactId }],
        },
      })
    : null;

  // Prevent duplicate linking if this invite contact is already bound to a different Telegram account
  if (contact && contact.telegramChatId && contact.telegramChatId !== chatId) {
    contact = null;
  }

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

  // Handle shared Telegram contact phone number (links phoneNumber <-> telegramChatId)
  if (update.message?.contact?.phone_number) {
    const rawPhone = update.message.contact.phone_number.trim();
    const formattedPhone = rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`;
    await prisma.contact.update({
      where: { id: contact.id },
      data: { phoneNumber: formattedPhone, telegramChatId: chatId },
    });
    await provider.sendMessage({
      chatId,
      text: `✅ Phone number <b>${formattedPhone}</b> is now linked to your Telegram account! You can now receive OTP codes and calls.`,
      parseMode: "HTML",
    });
    return { handled: true, conversationId: conversation.id, replySent: true };
  }

  // Handle /help command with calling instructions & quick-call buttons
  const lowerCmd = inboundText.trim().toLowerCase();
  if (lowerCmd === "/help" || lowerCmd === "help") {
    const helpText = [
      "🤖 <b>Available Bot Commands</b>",
      "",
      "• <code>/start</code> — Start or restart the bot menu",
      "• <code>/call</code> or type <b>call</b> — Start a live Voice Call with Portal Support",
      "• <code>/videocall</code> or type <b>video call</b> — Start a live Video Call",
      "• <code>/cancel</code> — Cancel current workflow",
      "• <code>/help</code> — Show this help menu",
    ].join("\n");
    await provider.sendMessage({
      chatId,
      text: helpText,
      parseMode: "HTML",
      buttons: [
        [
          { text: "📞 Call Support", callback_data: "call_support" },
          { text: "📹 Video Call", callback_data: "videocall_support" },
        ],
      ],
    });
    return { handled: true, conversationId: conversation.id, replySent: true };
  }

  // Handle end-user inbound call request (/call, /videocall, "call", "video call", or callback)
  if (
    lowerCmd === "/call" ||
    lowerCmd === "call" ||
    lowerCmd === "call support" ||
    lowerCmd === "/videocall" ||
    lowerCmd === "video call" ||
    lowerCmd === "videocall" ||
    lowerCmd === "call_support" ||
    lowerCmd === "videocall_support"
  ) {
    const mode =
      lowerCmd.includes("video") ? "VIDEO" : "VOICE";
    const roomId = `in-${contact.id.slice(-6)}-${Date.now().toString().slice(-4)}`;
    const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
    const joinUrl = `${base}/call/${roomId}?mode=${mode}&name=${encodeURIComponent(contact.name)}&contactId=${encodeURIComponent(contact.id)}&role=subscriber&dir=inbound`;

    await prisma.call.create({
      data: {
        organizationId,
        contactId: contact.id,
        direction: "INBOUND",
        status: "RINGING",
        durationSeconds: 0,
        callerNumber: contact.phoneNumber,
        calleeNumber: "Portal Support",
        notes: `INBOUND_CALL|room=${roomId}|mode=${mode}`,
      },
    });

    const isHttps = base.startsWith("https://");
    await provider.sendMessage({
      chatId,
      text: `📞 <b>Ringing Portal Support (${mode} Call)...</b>\n\nTap below to enter the call room while the agent answers:`,
      parseMode: "HTML",
      buttons: isHttps
        ? [[{ text: mode === "VIDEO" ? "📹 Join Video Call" : "📞 Join Voice Call", url: joinUrl }]]
        : undefined,
    });
    return { handled: true, conversationId: conversation.id, replySent: true };
  }

  // Handle deep-link call join (/start call_<roomId>)
  if (inboundText.startsWith("/start call_")) {
    const roomId = inboundText.replace("/start call_", "").trim();
    const base = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
    const joinUrl = `${base}/call/${roomId}?name=${encodeURIComponent(contact.name)}&contactId=${encodeURIComponent(contact.id)}&role=subscriber`;
    await provider.sendMessage({
      chatId,
      text: `📞 <b>Join Call Room</b>\n\nOpen this link to answer the call:\n${joinUrl}`,
      parseMode: "HTML",
    });
    return { handled: true, conversationId: conversation.id, replySent: true };
  }

  // 3.5. Check if a Specialized Bot Mode (Restaurant, Appointment, Research) is active
  const specRes = await handleSpecializedBotMode({
    organizationId,
    contact,
    chatId,
    inboundText,
    provider,
  });
  if (specRes.handled) {
    if (specRes.replyText) {
      await prisma.message.create({
        data: {
          organizationId,
          conversationId: conversation.id,
          contactId: contact.id,
          direction: "OUTBOUND",
          type: "TEXT",
          body: specRes.replyText.replace(/<[^>]+>/g, ""),
          telegramMessageId: specRes.telegramMessageId,
          status: "DELIVERED",
          isInside24hWindow: true,
        },
      });
    }
    return { handled: true, conversationId: conversation.id, replySent: true };
  }

  // 3.7. Try stateful multi-step published workflow execution
  const wfRes = await executeStatefulWorkflow({
    organizationId,
    contact,
    chatId,
    inboundText,
    provider,
  });
  if (wfRes.handled) {
    if (wfRes.replyText) {
      await prisma.message.create({
        data: {
          organizationId,
          conversationId: conversation.id,
          contactId: contact.id,
          direction: "OUTBOUND",
          type: "TEXT",
          body: wfRes.replyText.replace(/<[^>]+>/g, ""),
          telegramMessageId: wfRes.telegramMessageId,
          status: "DELIVERED",
          isInside24hWindow: true,
        },
      });
    }
    return { handled: true, conversationId: conversation.id, replySent: true };
  }

  // 4. Evaluate Chatbot Flows (single-node fallback)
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
    where: { organizationId, isPublished: true, triggerType: { not: "ACTIVE_BOT_MODE" } },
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

