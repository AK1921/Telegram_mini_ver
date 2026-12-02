import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { processTelegramUpdate } from "@/lib/telegram/bot-engine";
import { TelegramUpdate } from "@/lib/telegram/types";

export async function POST(req: NextRequest) {
  try {
    const orgIdParam = req.nextUrl.searchParams.get("org");
    const secretHeader = req.headers.get("x-telegram-bot-api-secret-token") || "";

    // Find matching TelegramConfig
    const config = orgIdParam
      ? await prisma.telegramConfig.findUnique({ where: { organizationId: orgIdParam } })
      : await prisma.telegramConfig.findFirst({ where: { isLiveMode: true } });

    if (!config) {
      return NextResponse.json({ error: "Telegram configuration not found" }, { status: 404 });
    }

    const expectedSecret = decryptSecret(config.webhookSecretEncrypted);
    if (expectedSecret) {
      const a = Buffer.from(secretHeader);
      const b = Buffer.from(expectedSecret);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json({ error: "Invalid webhook secret token" }, { status: 401 });
      }
    }

    const update: TelegramUpdate = await req.json();
    if (typeof update.update_id === "number" && update.update_id <= config.lastUpdateId) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }
    const result = await processTelegramUpdate(config.organizationId, update);

    if (update.update_id > config.lastUpdateId) {
      await prisma.telegramConfig.update({
        where: { id: config.id },
        data: { lastUpdateId: update.update_id },
      });
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (error: any) {
    console.error("Telegram webhook error:", error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

