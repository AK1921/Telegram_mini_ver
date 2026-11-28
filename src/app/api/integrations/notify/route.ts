import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { authenticateIntegrationRequest } from "@/lib/integrations/api-key";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

const ExternalNotifySchema = z.object({
  chatId: z.string().min(1).optional(),
  phoneNumber: z.string().min(1).optional(),
  idempotencyKey: z.string().min(1).max(128).optional(),
  source: z.string().min(1).max(64).default("external-app"),
  title: z.string().max(200).optional(),
  message: z.string().max(4000).optional(),
  metadata: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  documentUrl: z.string().url().optional(),
  documentBase64: z.string().optional(),
  fileName: z.string().max(255).optional(),
  mimeType: z.string().max(128).optional(),
  parseMode: z.enum(["HTML", "MarkdownV2", "Markdown"]).optional(),
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * External Project Integration Endpoint (e.g. ResumeForge, CI/CD, CRM, Webhooks).
 * Authenticates via Bearer API Key or x-api-key, validates JSON, prevents duplicates,
 * dispatches text + PDF/document to Telegram, and records Message + AuditLog.
 */
export async function POST(req: NextRequest) {
  const keyRecord = await authenticateIntegrationRequest(req);
  if (!keyRecord) {
    return NextResponse.json({ error: "Unauthorized: Invalid or revoked integration API key" }, { status: 401 });
  }

  try {
    const rawBody = await req.json();
    const parsed = ExternalNotifySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const organizationId = keyRecord.organizationId;

    // Duplicate request prevention
    if (payload.idempotencyKey) {
      const existing = await prisma.message.findFirst({
        where: { organizationId, externalRefId: payload.idempotencyKey },
      });
      if (existing) {
        return NextResponse.json({
          success: true,
          duplicate: true,
          messageId: existing.id,
          telegramMessageId: existing.telegramMessageId,
          status: existing.status,
        });
      }
    }

    // Resolve destination chatId: explicit chatId -> phoneNumber lookup -> key default -> org default -> first connected subscriber
    const tgConfig = await prisma.telegramConfig.findUnique({ where: { organizationId } });
    let targetChatId = payload.chatId || "";

    if (!targetChatId && payload.phoneNumber) {
      const byPhone = await prisma.contact.findFirst({
        where: {
          organizationId,
          phoneNumber: payload.phoneNumber.trim(),
          telegramChatId: { not: null },
        },
      });
      if (byPhone?.telegramChatId) targetChatId = byPhone.telegramChatId;
    }

    if (!targetChatId) {
      targetChatId = keyRecord.defaultChatId || tgConfig?.defaultChatId || "";
    }

    if (!targetChatId) {
      const firstConnected = await prisma.contact.findFirst({
        where: { organizationId, telegramChatId: { not: null } },
        orderBy: { updatedAt: "desc" },
      });
      if (firstConnected?.telegramChatId) targetChatId = firstConnected.telegramChatId;
    }

    if (!targetChatId) {
      return NextResponse.json(
        { error: "No connected Telegram subscriber found. Have at least one user send /start to your bot first." },
        { status: 400 }
      );
    }

    // Build formatted message
    const lines: string[] = [];
    if (payload.title) {
      lines.push(`<b>${escapeHtml(payload.title)}</b>`);
    } else {
      lines.push(`<b>[${escapeHtml(payload.source)}] Notification</b>`);
    }
    if (payload.message) {
      lines.push(escapeHtml(payload.message));
    }
    if (payload.metadata && Object.keys(payload.metadata).length > 0) {
      lines.push("");
      for (const [k, v] of Object.entries(payload.metadata)) {
        if (v !== null && v !== undefined) {
          lines.push(`• <b>${escapeHtml(k)}:</b> ${escapeHtml(String(v))}`);
        }
      }
    }

    const formattedText = lines.join("\n").slice(0, 4096);
    const documentBuffer = payload.documentBase64
      ? Buffer.from(payload.documentBase64, "base64")
      : undefined;

    const provider = await getTelegramProvider(organizationId);
    const sendResult = await provider.sendMessage({
      chatId: targetChatId,
      text: formattedText,
      parseMode: payload.parseMode || "HTML",
      documentUrl: payload.documentUrl,
      documentBuffer,
      fileName: payload.fileName || (documentBuffer ? "attachment.pdf" : undefined),
      mimeType: payload.mimeType || "application/pdf",
    });

    // Upsert Contact & Conversation
    const normalizedKey = `tg:${targetChatId}`;
    let contact = await prisma.contact.findFirst({
      where: {
        organizationId,
        OR: [{ telegramChatId: targetChatId }, { phoneNumber: normalizedKey }],
      },
    });
    if (!contact) {
      contact = await prisma.contact.create({
        data: {
          organizationId,
          phoneNumber: normalizedKey,
          telegramChatId: targetChatId,
          channel: "TELEGRAM",
          name: `${keyRecord.name} (${targetChatId})`,
          optInStatus: "OPTED_IN",
        },
      });
    }

    const now = new Date();
    const conversation = await prisma.conversation.upsert({
      where: { organizationId_contactId: { organizationId, contactId: contact.id } },
      update: { lastMessageAt: now },
      create: {
        organizationId,
        contactId: contact.id,
        status: "OPEN",
        lastMessageAt: now,
      },
    });

    const msg = await prisma.message.create({
      data: {
        organizationId,
        conversationId: conversation.id,
        contactId: contact.id,
        direction: "OUTBOUND",
        type: documentBuffer || payload.documentUrl ? "DOCUMENT" : "TEXT",
        body: formattedText,
        mediaUrl: payload.documentUrl || null,
        fileName: payload.fileName || null,
        mimeType: payload.mimeType || null,
        telegramMessageId: sendResult.telegramMessageId || null,
        externalRefId: payload.idempotencyKey || null,
        status: sendResult.status,
        errorCode: sendResult.errorCode || null,
        errorReason: sendResult.errorReason || null,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId,
        action: "EXTERNAL_INTEGRATION_DELIVERY",
        entityType: "INTEGRATION_API_KEY",
        entityId: keyRecord.id,
        detailsJson: JSON.stringify({
          integrationName: keyRecord.name,
          source: payload.source,
          chatId: targetChatId,
          hasDocument: Boolean(documentBuffer || payload.documentUrl),
          status: sendResult.status,
          idempotencyKey: payload.idempotencyKey || null,
        }),
      },
    });

    return NextResponse.json(
      {
        success: sendResult.success,
        duplicate: false,
        messageId: msg.id,
        telegramMessageId: sendResult.telegramMessageId,
        status: sendResult.status,
        error: sendResult.errorReason,
      },
      { status: sendResult.success ? 200 : 502 }
    );
  } catch (error: any) {
    console.error("External notify error:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

