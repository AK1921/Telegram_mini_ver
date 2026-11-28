import prisma from "../prisma";
import { decryptSecret } from "../crypto";
import { ITelegramProvider } from "./types";
import { MockTelegramProvider, TelegramProvider } from "./telegram-provider";

export async function getTelegramProvider(organizationId: string): Promise<ITelegramProvider> {
  const config = await prisma.telegramConfig.findUnique({
    where: { organizationId },
  });

  if (!config || !config.isLiveMode) {
    return new MockTelegramProvider();
  }

  const botToken = decryptSecret(config.botTokenEncrypted);
  if (!botToken) {
    console.warn("[TELEGRAM PROVIDER FACTORY] Live mode enabled but bot token is missing. Falling back to MockTelegramProvider.");
    return new MockTelegramProvider();
  }

  return new TelegramProvider(botToken);
}

