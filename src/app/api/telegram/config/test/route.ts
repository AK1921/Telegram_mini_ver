import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { MockTelegramProvider, TelegramProvider } from "@/lib/telegram/telegram-provider";

export async function POST(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json().catch(() => ({}));
    const rawBodyToken = body.botToken && !String(body.botToken).startsWith("••••") ? String(body.botToken).trim() : "";

    const config = await prisma.telegramConfig.findUnique({
      where: { organizationId: user.organizationId },
    });

    const tokenToTest = rawBodyToken || (config ? decryptSecret(config.botTokenEncrypted) : "");

    if (!tokenToTest) {
      const mock = new MockTelegramProvider();
      const res = await mock.getMe();
      return NextResponse.json({
        success: true,
        mode: "MOCK",
        bot: res.bot,
        message: "Mock mode active (no live BotFather token saved yet).",
      });
    }

    const provider = new TelegramProvider(tokenToTest);
    const result = await provider.getMe();

    if (!result.success || !result.bot) {
      return NextResponse.json(
        { success: false, error: result.error || "Invalid BotFather token" },
        { status: 400 }
      );
    }

    // Persist verified bot metadata
    await prisma.telegramConfig.upsert({
      where: { organizationId: user.organizationId },
      update: {
        botId: String(result.bot.id),
        botUsername: result.bot.username,
        botFirstName: result.bot.first_name,
        updatedBy: user.email,
      },
      create: {
        organizationId: user.organizationId,
        botId: String(result.bot.id),
        botUsername: result.bot.username,
        botFirstName: result.bot.first_name,
        updatedBy: user.email,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "TEST_TELEGRAM_CONNECTION",
        entityType: "TELEGRAM_CONFIG",
        detailsJson: JSON.stringify({
          botId: result.bot.id,
          botUsername: result.bot.username,
        }),
      },
    });

    return NextResponse.json({
      success: true,
      mode: "LIVE",
      bot: result.bot,
      message: `Connected to @${result.bot.username} (${result.bot.first_name})`,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || "Connection test failed" }, { status: 500 });
  }
}

