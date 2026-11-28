import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

function detectMediaKind(mimeType?: string, fileName?: string, explicitType?: string): "DOCUMENT" | "IMAGE" | "AUDIO" | "VIDEO" | "TEXT" {
  if (explicitType === "IMAGE" || mimeType?.startsWith("image/")) return "IMAGE";
  if (explicitType === "AUDIO" || mimeType?.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac)$/i.test(fileName || "")) return "AUDIO";
  if (explicitType === "VIDEO" || mimeType?.startsWith("video/") || /\.(mp4|mov|webm|mkv)$/i.test(fileName || "")) return "VIDEO";
  if (explicitType === "DOCUMENT" || fileName) return "DOCUMENT";
  return "TEXT";
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const {
      contactId,
      chatId,
      phoneNumber,
      type = "TEXT",
      text,
      parseMode,
      documentUrl,
      documentBase64,
      fileBase64,
      fileName,
      mimeType,
      photoUrl,
      buttons,
      replyToMessageId,
      replyToBody,
    } = body;

    let contact: any = null;
    let targetChatId = chatId ? String(chatId).trim() : "";

    if (contactId) {
      contact = await prisma.contact.findFirst({
        where: { id: contactId, organizationId: user.organizationId },
      });
    } else if (phoneNumber) {
      const cleanPhone = String(phoneNumber).trim();
      contact = await prisma.contact.findFirst({
        where: {
          organizationId: user.organizationId,
          OR: [{ phoneNumber: cleanPhone }, { telegramChatId: cleanPhone }],
        },
      });
    } else if (targetChatId) {
      const normalizedKey = `tg:${targetChatId}`;
      contact = await prisma.contact.findFirst({
        where: {
          organizationId: user.organizationId,
          OR: [{ telegramChatId: targetChatId }, { phoneNumber: normalizedKey }, { phoneNumber: targetChatId }],
        },
      });
      if (!contact) {
        contact = await prisma.contact.create({
          data: {
            organizationId: user.organizationId,
            phoneNumber: normalizedKey,
            telegramChatId: targetChatId,
            channel: "TELEGRAM",
            name: `Telegram ${targetChatId}`,
            optInStatus: "OPTED_IN",
          },
        });
      }
    }

    if (contact && !targetChatId) {
      targetChatId = contact.telegramChatId || (contact.phoneNumber.startsWith("tg:") ? contact.phoneNumber.replace(/^tg:/, "") : "");
    }

    if (!contact) {
      return NextResponse.json({ error: "Subscriber not found. Add them first or have them send /start to your bot." }, { status: 400 });
    }

    if (!targetChatId) {
      return NextResponse.json(
        { error: "This subscriber has not started your Telegram bot yet, so no Chat ID is linked. Share the bot invite link with them first." },
        { status: 400 }
      );
    }

    if (contact.optInStatus === "OPTED_OUT") {
      return NextResponse.json({ error: "Subscriber has opted out" }, { status: 400 });
    }

    const provider = await getTelegramProvider(user.organizationId);
    const base64Payload = fileBase64 || documentBase64;
    const buffer = base64Payload ? Buffer.from(base64Payload, "base64") : undefined;
    const mediaKind = buffer || documentUrl || photoUrl ? detectMediaKind(mimeType, fileName, type) : "TEXT";

    const sendResult = await provider.sendMessage({
      chatId: targetChatId,
      text: text || "",
      parseMode,
      documentUrl,
      photoUrl,
      documentBuffer: mediaKind === "DOCUMENT" ? buffer : undefined,
      photoBuffer: mediaKind === "IMAGE" ? buffer : undefined,
      audioBuffer: mediaKind === "AUDIO" ? buffer : undefined,
      videoBuffer: mediaKind === "VIDEO" ? buffer : undefined,
      mediaKind: mediaKind === "TEXT" ? undefined : mediaKind,
      fileName,
      mimeType,
      buttons,
      replyToMessageId,
    });

    const now = new Date();
    const conversation = await prisma.conversation.upsert({
      where: {
        organizationId_contactId: {
          organizationId: user.organizationId,
          contactId: contact.id,
        },
      },
      update: { lastMessageAt: now },
      create: {
        organizationId: user.organizationId,
        contactId: contact.id,
        status: "OPEN",
        lastMessageAt: now,
      },
    });

    const msgType = mediaKind !== "TEXT" ? mediaKind : buttons?.length ? "INTERACTIVE" : type;

    const savedMessage = await prisma.message.create({
      data: {
        organizationId: user.organizationId,
        conversationId: conversation.id,
        contactId: contact.id,
        direction: "OUTBOUND",
        type: msgType,
        body: text || (fileName ? `[${mediaKind}: ${fileName}]` : photoUrl ? "[Photo]" : ""),
        mediaUrl: documentUrl || photoUrl || null,
        fileName: fileName || null,
        mimeType: mimeType || null,
        telegramMessageId: sendResult.telegramMessageId || null,
        status: sendResult.status,
        errorCode: sendResult.errorCode || null,
        errorReason: sendResult.errorReason || null,
        isInside24hWindow: true,
        ...(replyToBody
          ? {
              statusEvents: {
                create: {
                  status: sendResult.status,
                  rawPayloadJson: JSON.stringify({
                    replyToBody: String(replyToBody).slice(0, 200),
                    replyToMessageId: replyToMessageId || null,
                  }),
                },
              },
            }
          : {}),
      },
    });

    return NextResponse.json({
      success: sendResult.success,
      message: savedMessage,
      sendResult,
    });
  } catch (error: any) {
    console.error("Telegram send error:", error);
    return NextResponse.json({ error: error.message || "Failed to send Telegram message" }, { status: 500 });
  }
}
