import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function GET(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const provider = await getTelegramProvider(user.organizationId);
  const info = await provider.getWebhookInfo();
  return NextResponse.json(info);
}

export async function POST(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { action = "register", webhookUrl } = body;

    const config = await prisma.telegramConfig.findUnique({
      where: { organizationId: user.organizationId },
    });

    const provider = await getTelegramProvider(user.organizationId);

    if (action === "delete") {
      const res = await provider.deleteWebhook();
      await prisma.auditLog.create({
        data: {
          organizationId: user.organizationId,
          userId: user.userId,
          userEmail: user.email,
          action: "DELETE_TELEGRAM_WEBHOOK",
          entityType: "TELEGRAM_CONFIG",
        },
      });
      return NextResponse.json(res);
    }

    if (action === "commands") {
      const ok = await provider.setMyCommands([
        { command: "start", description: "Start interacting with the bot" },
        { command: "call", description: "Call Portal Support (Voice)" },
        { command: "videocall", description: "Video Call Portal Support" },
        { command: "help", description: "Show available commands" },
        { command: "status", description: "Check latest updates" },
      ]);
      return NextResponse.json({ success: ok });
    }

    const targetUrl =
      webhookUrl ||
      config?.webhookUrl ||
      `${process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin}/api/telegram/webhook?org=${user.organizationId}`;

    const secretToken = config?.webhookSecretEncrypted
      ? decryptSecret(config.webhookSecretEncrypted)
      : undefined;

    const res = await provider.setWebhook(targetUrl, secretToken || undefined);
    if (res.success && config) {
      await prisma.telegramConfig.update({
        where: { id: config.id },
        data: { webhookUrl: targetUrl },
      });
    }

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "REGISTER_TELEGRAM_WEBHOOK",
        entityType: "TELEGRAM_CONFIG",
        detailsJson: JSON.stringify({ targetUrl, success: res.success }),
      },
    });

    return NextResponse.json(res);
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

