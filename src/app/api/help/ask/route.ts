import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

function parseSendCommand(raw: string): { targetName: string; messageText: string } | null {
  // Matches:
  // "go to subscribers and send the msg to Sai hai hello"
  // "send message to Sai hello"
  // "send msg to Sai: hai hello"
  // "message Sai hello there"
  const patterns = [
    /(?:send\s+(?:a\s+)?(?:the\s+)?(?:message|msg)\s+to\s+)(?:the\s+)?([a-zA-Z0-9_@.-]+)\s*(?:the\s+(?:message|msg)\s+is\s+|that\s+|:|-)?\s+(.+)/i,
    /(?:message|msg)\s+([a-zA-Z0-9_@.-]+)\s*(?::|-)?\s+(.+)/i,
  ];
  for (const re of patterns) {
    const m = raw.trim().match(re);
    if (m && m[1] && m[2]) {
      const cleanedMsg = m[2].replace(/^(?:the\s+)?(?:message|msg)\s+/i, "").replace(/\s+(?:and\s+send|send)$/i, "").trim();
      if (cleanedMsg) {
        return { targetName: m[1].trim(), messageText: cleanedMsg };
      }
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const { question } = await req.json();
    if (!question || typeof question !== "string") {
      return NextResponse.json({ error: "Question is required" }, { status: 400 });
    }

    const q = question.toLowerCase();
    const suggestedFollowUps = [
      "Tell me about Dashboard",
      "Change my email or password",
      "Tell me about Subscribers",
      "How do I use Chatbot Builder?",
    ];

    // 1. Send message to a subscriber via natural language / voice command
    const sendCmd = parseSendCommand(question);
    if (sendCmd && (q.includes("send") || q.includes("message") || q.includes("msg"))) {
      const allContacts = await prisma.contact.findMany({
        where: { organizationId: user.organizationId },
      });

      const targetLower = sendCmd.targetName.toLowerCase().replace(/^@/, "");
      const matched = allContacts.find(
        (c) =>
          c.name.toLowerCase() === targetLower ||
          c.name.toLowerCase().includes(targetLower) ||
          (c.telegramUsername && c.telegramUsername.toLowerCase() === targetLower) ||
          c.phoneNumber === sendCmd.targetName
      );

      if (!matched) {
        return NextResponse.json({
          answer: `Subscriber "${sendCmd.targetName}" was not found in your Subscribers list.`,
          relatedLink: "/contacts",
          suggestedQuestions: suggestedFollowUps,
        });
      }

      const chatId =
        matched.telegramChatId ||
        (matched.phoneNumber.startsWith("tg:") ? matched.phoneNumber.replace(/^tg:/, "") : "");

      if (!chatId) {
        return NextResponse.json({
          answer: `Subscriber "${matched.name}" is in your list, but they have not started your Telegram bot yet. Share their invite link from Subscribers first.`,
          relatedLink: "/contacts",
          suggestedQuestions: suggestedFollowUps,
        });
      }

      const provider = await getTelegramProvider(user.organizationId);
      const sendRes = await provider.sendMessage({
        chatId,
        text: sendCmd.messageText,
      });

      const now = new Date();
      const conv = await prisma.conversation.upsert({
        where: { organizationId_contactId: { organizationId: user.organizationId, contactId: matched.id } },
        update: { lastMessageAt: now },
        create: { organizationId: user.organizationId, contactId: matched.id, status: "OPEN", lastMessageAt: now },
      });

      await prisma.message.create({
        data: {
          organizationId: user.organizationId,
          conversationId: conv.id,
          contactId: matched.id,
          direction: "OUTBOUND",
          type: "TEXT",
          body: sendCmd.messageText,
          telegramMessageId: sendRes.telegramMessageId || null,
          status: sendRes.status,
          errorCode: sendRes.errorCode || null,
          errorReason: sendRes.errorReason || null,
        },
      });

      return NextResponse.json({
        answer: sendRes.success
          ? `Message sent to ${matched.name} on Telegram:\n"${sendCmd.messageText}"`
          : `Failed to send to ${matched.name}: ${sendRes.errorReason || "Telegram error"}`,
        relatedLink: "/inbox",
        suggestedQuestions: suggestedFollowUps,
      });
    }

    // 2. Credentials / Password change or Forgot Password
    if (
      q.includes("password") ||
      q.includes("credential") ||
      q.includes("forgot") ||
      (q.includes("change") && q.includes("email"))
    ) {
      const isForgot = q.includes("forgot") || q.includes("show") || q.includes("current password");
      return NextResponse.json({
        answer: isForgot
          ? `Account Credentials\n\n• Current Email: ${user.email}\n• Role: ${user.role}\n\nFor security, passwords are stored as one-way bcrypt hashes and cannot be revealed in plain text. You can update your email or set a new password using the form below.`
          : `Update Portal Credentials\n\nYou can change your login email or password right here using the form below.`,
        action: "OPEN_CREDENTIALS_FORM",
        currentEmail: user.email,
        relatedLink: "/settings",
        suggestedQuestions: suggestedFollowUps,
      });
    }

    let answer = "";
    let relatedLink = "/dashboard";

    if (q.includes("dashboard") || q.includes("analytics") || q.includes("funnel")) {
      answer =
        "Dashboard Overview\n\n" +
        "The Dashboard gives you a live summary of your Telegram Bot performance:\n" +
        "• Primary KPIs: Total Sent, Delivered, Read, and Failed message counts with delivery percentages.\n" +
        "• Operational Summary: Connected Telegram Subscribers, Files & Media Sent, and Published Chatbot Flows.\n" +
        "• Stepped Delivery Funnel: 4-stage visual breakdown showing how many sent messages were delivered and read.\n" +
        "• Recent Message Log: Paginated table of your latest inbound and outbound messages, filterable by Today, Last 7d, or Last 30d.";
      relatedLink = "/dashboard";
    } else if (q.includes("inbox") || q.includes("reply") || q.includes("chat")) {
      answer =
        "Shared Inbox\n\n" +
        "Manage all two-way Telegram conversations in real time:\n" +
        "• Auto-Sync: New incoming messages appear automatically every few seconds with optional sound and desktop push alerts.\n" +
        "• Message Dropdown: Click the arrow at the top-right corner of any bubble to Reply (with quoted preview), React with emojis, Edit your sent messages, Forward to another subscriber, or Delete.\n" +
        "• Attachments & Stickers: Use the paperclip icon to send images, songs, videos, PDFs, or any file, or pick quick stickers & emojis.\n" +
        "• Close Chat: Click the X button in the chat header anytime to return to the inbox overview.";
      relatedLink = "/inbox";
    } else if (q.includes("subscriber") || q.includes("contact") || q.includes("add") || q.includes("person") || q.includes("call")) {
      answer =
        "Subscribers & Contacts\n\n" +
        "Organize your Telegram audience and message or call them directly:\n" +
        "• Add Subscriber: Save people with their Country Prefix, Phone Number, Name, and optional Telegram Chat ID or username. If they haven't started your bot yet, copy the 1-click Invite Link so they can tap Start once.\n" +
        "• Bulk File & Message Send: Use the checkboxes to select multiple subscribers and send one PDF, image, or message to all of them at once.\n" +
        "• Inline Chat & Calls: Click Chat on any subscriber to open a slide-over chat drawer with Voice Call and Video Call support.";
      relatedLink = "/contacts";
    } else if (q.includes("campaign") || q.includes("broadcast")) {
      answer =
        "Campaigns\n\n" +
        "Send free bulk broadcasts to your Telegram subscribers:\n" +
        "• Click New Telegram Campaign, write your message, and optionally attach a PDF or document URL.\n" +
        "• Target all opted-in subscribers or a specific group, and launch immediately or schedule for later.\n" +
        "• Track total recipients, delivered count, and failed count on each campaign card.";
      relatedLink = "/campaigns";
    } else if (q.includes("chatbot") || q.includes("flow") || q.includes("bot builder") || q.includes("template")) {
      answer =
        "Chatbot Builder\n\n" +
        "Build automated Telegram replies using the visual flow canvas:\n" +
        "• 5 Ready-to-Use Templates: Welcome Flow, Keyword Auto-Reply, Button Menu Flow, Lead Capture Flow (Name, Phone, City, Save), and Fallback Flow.\n" +
        "• Trigger, Condition & Action Nodes: Configure Send Text, Send PDF, Send Buttons, Save Answer, or Forward to Admin.\n" +
        "• Live Testing: Click Test in Telegram to send a live test, then click Save Flow to publish.";
      relatedLink = "/chatbot";
    } else if (q.includes("history") || q.includes("log")) {
      answer =
        "Message History & Audit Logs\n\n" +
        "• Message History lets you search, filter by Inbound or Outbound, and browse paginated message records.\n" +
        "• Audit Logs tracks security events such as logins, bot configuration updates, API key changes, and company updates with pagination.";
      relatedLink = "/messages";
    } else if (q.includes("file") || q.includes("document") || q.includes("pdf")) {
      answer =
        "Files & Documents\n\n" +
        "Upload and send PDFs, images, audio, videos, or any file (up to 50 MB) directly to a connected subscriber selected from the dropdown, and review the full file transfer log.";
      relatedLink = "/files";
    } else if (q.includes("integrat") || q.includes("api") || q.includes("resumeforge") || q.includes("key")) {
      answer =
        "External Integrations\n\n" +
        "Connect external apps like ResumeForge to send alerts and PDFs to Telegram:\n" +
        "• Generate an API key, choose a default subscriber (or leave on auto-select), and copy or regenerate keys anytime.\n" +
        "• Use the built-in Test External Integration Live form to send a test alert immediately.";
      relatedLink = "/integrations";
    } else if (q.includes("setting") || q.includes("company") || q.includes("user")) {
      answer =
        "Portal Settings\n\n" +
        "• Update your Company or Workspace Name (Owner).\n" +
        "• Change your own account password securely.\n" +
        "• Create new Admin or Agent team logins, reset team passwords, or remove non-owner users.";
      relatedLink = "/settings";
    } else if (q.includes("config") || q.includes("token") || q.includes("webhook") || q.includes("test") || q.includes("connect")) {
      answer =
        "Bot Configuration\n\n" +
        "Owner-only vault for your BotFather token and connection settings:\n" +
        "• Test Connection verifies your bot identity live.\n" +
        "• Toggle between Live Telegram Bot mode and Mock Simulator mode.\n" +
        "• Register HTTPS webhooks, sync bot commands, or run local polling.";
      relatedLink = "/config";
    } else if (q.includes("free") || q.includes("cost") || q.includes("lifetime")) {
      answer =
        "Telegram Bot API Pricing\n\n" +
        "The official Telegram Bot API is 100% free for life — no trial limits, no per-message fees, no 24-hour window restrictions, and no template approval fees.";
      relatedLink = "/dashboard";
    } else {
      answer =
        "Telegram Portal Assistant\n\n" +
        "You can ask or use your microphone to:\n" +
        "• Explain any page (Dashboard, Shared Inbox, Subscribers, Campaigns, Chatbot Builder)\n" +
        "• Send a message to any subscriber (e.g. \"Send message to Sai hai hello\")\n" +
        "• Change your portal email or password";
      relatedLink = "/dashboard";
    }

    return NextResponse.json({
      answer,
      relatedLink,
      suggestedQuestions: suggestedFollowUps,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
