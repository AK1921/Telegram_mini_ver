import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireOwner } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const config = await prisma.telegramConfig.findUnique({
    where: { organizationId: user.organizationId },
  });

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin || "https://yourdomain.com";
  const defaultWebhookUrl = `${baseUrl}/api/telegram/webhook?org=${user.organizationId}`;

  if (!config) {
    return NextResponse.json({
      config: {
        botTokenMasked: "",
        hasBotToken: false,
        botUsername: "",
        botFirstName: "",
        botId: "",
        webhookSecretMasked: "",
        webhookUrl: defaultWebhookUrl,
        defaultChatId: "",
        isLiveMode: false,
        usePolling: false,
      },
    });
  }

  const rawToken = decryptSecret(config.botTokenEncrypted);
  const rawSecret = decryptSecret(config.webhookSecretEncrypted);

  return NextResponse.json({
    config: {
      botTokenMasked: maskSecret(rawToken),
      hasBotToken: Boolean(rawToken),
      botUsername: config.botUsername,
      botFirstName: config.botFirstName,
      botId: config.botId,
      webhookSecretMasked: maskSecret(rawSecret),
      hasWebhookSecret: Boolean(rawSecret),
      webhookUrl: config.webhookUrl || defaultWebhookUrl,
      defaultChatId: config.defaultChatId,
      isLiveMode: config.isLiveMode,
      usePolling: config.usePolling,
      lastUpdateId: config.lastUpdateId,
      updatedAt: config.updatedAt,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const {
      botToken,
      webhookSecret,
      webhookUrl,
      defaultChatId,
      isLiveMode,
      usePolling,
    } = body;

    const existing = await prisma.telegramConfig.findUnique({
      where: { organizationId: user.organizationId },
    });

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin || "https://yourdomain.com";
    const resolvedWebhookUrl =
      webhookUrl !== undefined
        ? webhookUrl
        : existing?.webhookUrl || `${baseUrl}/api/telegram/webhook?org=${user.organizationId}`;

    const updateData: any = {
      webhookUrl: resolvedWebhookUrl,
      defaultChatId: defaultChatId !== undefined ? String(defaultChatId).trim() : existing?.defaultChatId || "",
      isLiveMode: isLiveMode !== undefined ? Boolean(isLiveMode) : existing?.isLiveMode ?? false,
      usePolling: usePolling !== undefined ? Boolean(usePolling) : existing?.usePolling ?? false,
      updatedBy: user.email,
    };

    const tokenProvided = Boolean(botToken && !String(botToken).startsWith("••••"));
    if (tokenProvided) {
      updateData.botTokenEncrypted = encryptSecret(String(botToken).trim());
    }

    const secretProvided = Boolean(webhookSecret && !String(webhookSecret).startsWith("••••"));
    if (secretProvided) {
      updateData.webhookSecretEncrypted = encryptSecret(String(webhookSecret).trim());
    } else if (!existing?.webhookSecretEncrypted) {
      // Auto-generate a strong webhook secret if none exists yet
      updateData.webhookSecretEncrypted = encryptSecret(crypto.randomBytes(24).toString("hex"));
    }

    const config = await prisma.telegramConfig.upsert({
      where: { organizationId: user.organizationId },
      update: updateData,
      create: {
        organizationId: user.organizationId,
        botTokenEncrypted: tokenProvided ? encryptSecret(String(botToken).trim()) : "",
        webhookSecretEncrypted: secretProvided
          ? encryptSecret(String(webhookSecret).trim())
          : encryptSecret(crypto.randomBytes(24).toString("hex")),
        webhookUrl: resolvedWebhookUrl,
        defaultChatId: defaultChatId ? String(defaultChatId).trim() : "",
        isLiveMode: Boolean(isLiveMode),
        usePolling: Boolean(usePolling),
        updatedBy: user.email,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "UPDATE_TELEGRAM_CONFIG",
        entityType: "TELEGRAM_CONFIG",
        entityId: config.id,
        detailsJson: JSON.stringify({
          isLiveMode: config.isLiveMode,
          usePolling: config.usePolling,
          tokenUpdated: tokenProvided,
          secretUpdated: secretProvided,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      config: {
        botUsername: config.botUsername,
        botFirstName: config.botFirstName,
        botId: config.botId,
        isLiveMode: config.isLiveMode,
        usePolling: config.usePolling,
        defaultChatId: config.defaultChatId,
        webhookUrl: config.webhookUrl,
      },
    });
  } catch (error: any) {
    console.error("Telegram config save error:", error);
    return NextResponse.json({ error: error.message || "Failed to save Telegram config" }, { status: 500 });
  }
}

