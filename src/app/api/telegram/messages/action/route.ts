import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { action, messageId, emoji, targetContactId, newText } = body;

    const message = await prisma.message.findFirst({
      where: { id: messageId, organizationId: user.organizationId },
      include: { contact: true },
    });

    if (!message) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const provider = await getTelegramProvider(user.organizationId);
    const sourceChatId = message.contact.telegramChatId || message.contact.phoneNumber.replace(/^tg:/, "");

    if (action === "react") {
      if (!emoji) return NextResponse.json({ error: "Emoji is required" }, { status: 400 });

      if (message.telegramMessageId && sourceChatId) {
        await provider.setMessageReaction(sourceChatId, message.telegramMessageId, emoji);
      }

      let reactions: string[] = [];
      try {
        reactions = JSON.parse((message as any).reactionsJson || "[]");
      } catch {
        reactions = [];
      }
      if (reactions.includes(emoji)) {
        reactions = reactions.filter((r) => r !== emoji);
      } else {
        reactions.push(emoji);
      }

      const updated = await prisma.message.update({
        where: { id: message.id },
        data: { reactionsJson: JSON.stringify(reactions) } as any,
      });

      return NextResponse.json({ success: true, reactions, message: updated });
    }

    if (action === "forward") {
      if (!targetContactId) {
        return NextResponse.json({ error: "Target subscriber is required" }, { status: 400 });
      }
      const target = await prisma.contact.findFirst({
        where: { id: targetContactId, organizationId: user.organizationId },
      });
      if (!target) {
        return NextResponse.json({ error: "Target subscriber not found" }, { status: 404 });
      }
      const toChatId = target.telegramChatId || (target.phoneNumber.startsWith("tg:") ? target.phoneNumber.replace(/^tg:/, "") : "");
      if (!toChatId) {
        return NextResponse.json({ error: "Target subscriber does not have a linked Telegram Chat ID yet" }, { status: 400 });
      }

      let sendResult;
      if (message.telegramMessageId && sourceChatId && provider.isLive) {
        sendResult = await provider.forwardMessage(toChatId, sourceChatId, message.telegramMessageId);
      } else {
        sendResult = await provider.sendMessage({
          chatId: toChatId,
          text: `Forwarded message:\n${message.body}`,
          documentUrl: message.mediaUrl || undefined,
        });
      }

      const now = new Date();
      const conv = await prisma.conversation.upsert({
        where: { organizationId_contactId: { organizationId: user.organizationId, contactId: target.id } },
        update: { lastMessageAt: now },
        create: { organizationId: user.organizationId, contactId: target.id, status: "OPEN", lastMessageAt: now },
      });

      const forwardedMsg = await prisma.message.create({
        data: {
          organizationId: user.organizationId,
          conversationId: conv.id,
          contactId: target.id,
          direction: "OUTBOUND",
          type: message.type,
          body: message.body,
          mediaUrl: message.mediaUrl,
          fileName: message.fileName,
          mimeType: message.mimeType,
          telegramMessageId: sendResult.telegramMessageId || null,
          status: sendResult.status,
        },
      });

      return NextResponse.json({ success: sendResult.success, message: forwardedMsg, error: sendResult.errorReason });
    }

    if (action === "edit") {
      if (!newText || !String(newText).trim()) {
        return NextResponse.json({ error: "New text is required" }, { status: 400 });
      }
      if (message.telegramMessageId && sourceChatId) {
        const editRes = await provider.editMessageText(sourceChatId, message.telegramMessageId, String(newText).trim());
        if (!editRes.success && provider.isLive) {
          return NextResponse.json({ error: editRes.error || "Telegram edit failed" }, { status: 400 });
        }
      }
      const updated = await prisma.message.update({
        where: { id: message.id },
        data: { body: String(newText).trim() },
      });
      return NextResponse.json({ success: true, message: updated });
    }

    if (action === "delete") {
      if (message.telegramMessageId && sourceChatId) {
        await provider.deleteMessage(sourceChatId, message.telegramMessageId);
      }
      await prisma.message.delete({ where: { id: message.id } });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Action failed" }, { status: 500 });
  }
}

