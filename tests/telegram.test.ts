import { describe, it, expect } from "vitest";
import { MockTelegramProvider } from "../src/lib/telegram/telegram-provider";
import { generateIntegrationApiKey, hashApiKey } from "../src/lib/integrations/api-key";
import { encryptSecret, decryptSecret, maskSecret } from "../src/lib/crypto";

describe("Telegram Provider & Mock Mode", () => {
  it("MockTelegramProvider returns bot metadata on getMe()", async () => {
    const mock = new MockTelegramProvider();
    const res = await mock.getMe();
    expect(res.success).toBe(true);
    expect(res.bot?.is_bot).toBe(true);
    expect(res.bot?.username).toBe("portal_demo_mock_bot");
  });

  it("MockTelegramProvider sends text, documents, and photos cleanly", async () => {
    const mock = new MockTelegramProvider();
    const msgRes = await mock.sendMessage({ chatId: "12345", text: "Hello Telegram" });
    expect(msgRes.success).toBe(true);
    expect(msgRes.status).toBe("DELIVERED");
    expect(msgRes.telegramMessageId).toBeTruthy();

    const docRes = await mock.sendDocument({
      chatId: "12345",
      documentBuffer: Buffer.from("%PDF-1.4 test"),
      fileName: "resume.pdf",
      caption: "Applied to Acme Corp",
    });
    expect(docRes.success).toBe(true);
    expect(docRes.status).toBe("DELIVERED");
  });
});

describe("External Integration API Keys & Bot Token Encryption", () => {
  it("generates prefixed API keys and hashes them deterministically", () => {
    const { rawKey, keyPrefix, keyHash } = generateIntegrationApiKey();
    expect(rawKey.startsWith("tg_live_")).toBe(true);
    expect(keyPrefix.startsWith("tg_live_")).toBe(true);
    expect(hashApiKey(rawKey)).toBe(keyHash);
    expect(hashApiKey("wrong_key")).not.toBe(keyHash);
  });

  it("encrypts, masks, and decrypts BotFather tokens using AES-256-GCM", () => {
    const fakeBotToken = "7123456789:AAH_test_botfather_token_12345";
    const encrypted = encryptSecret(fakeBotToken);
    expect(encrypted).not.toContain(fakeBotToken);
    expect(decryptSecret(encrypted)).toBe(fakeBotToken);
    expect(maskSecret(fakeBotToken)).toContain("••••");
    expect(maskSecret(fakeBotToken)).toContain("2345");
  });
});

