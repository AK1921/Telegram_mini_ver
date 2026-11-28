import { describe, it, expect } from "vitest";
import { encryptSecret, decryptSecret, maskSecret, verifyMetaSignature } from "@/lib/crypto";
import {
  isUSPhoneNumber,
  checkUSMarketingRestriction,
  isCustomerWindowActive,
  META_ERROR_EXPLANATIONS,
} from "@/lib/whatsapp/pricing";
import { signAccessToken, verifyAccessToken } from "@/lib/jwt";

describe("Crypto & Security", () => {
  it("should encrypt and decrypt secrets cleanly with AES-256-GCM", () => {
    const original = "EAAG_meta_system_user_access_token_secret_998877";
    const encrypted = encryptSecret(original);
    expect(encrypted).not.toBe(original);
    expect(encrypted).toContain(":"); // contains iv:tag:encrypted

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(original);
  });

  it("should mask secrets to show only last 4 chars", () => {
    expect(maskSecret("supersecrettoken1234")).toBe("••••1234");
    expect(maskSecret("1234")).toBe("••••");
  });

  it("should verify Meta Webhook signature", () => {
    const rawPayload = JSON.stringify({ entry: [] });
    const appSecret = "test_meta_app_secret";
    const crypto = require("crypto");
    const hmac = crypto.createHmac("sha256", appSecret).update(rawPayload).digest("hex");
    const header = `sha256=${hmac}`;

    expect(verifyMetaSignature(rawPayload, header, appSecret)).toBe(true);
    expect(verifyMetaSignature(rawPayload, "sha256=invalid", appSecret)).toBe(false);
  });

  it("should sign and verify JWT tokens with roles", () => {
    const payload = {
      userId: "u123",
      email: "owner@company.com",
      role: "OWNER" as const,
      organizationId: "org1",
      name: "Alex",
    };
    const token = signAccessToken(payload);
    const decoded = verifyAccessToken(token);

    expect(decoded?.userId).toBe("u123");
    expect(decoded?.role).toBe("OWNER");
  });
});

describe("WhatsApp Policies & Business Rules", () => {
  it("should detect US/Canada (+1) phone numbers", () => {
    expect(isUSPhoneNumber("+14155552671")).toBe(true);
    expect(isUSPhoneNumber("14155552671")).toBe(true);
    expect(isUSPhoneNumber("+447911123456")).toBe(false);
    expect(isUSPhoneNumber("+919876543210")).toBe(false);
  });

  it("should restrict marketing templates to US numbers with explicit warning", () => {
    const usMarketing = checkUSMarketingRestriction("+14155552671", "MARKETING");
    expect(usMarketing.restricted).toBe(true);
    expect(usMarketing.warning).toContain("131049");

    // Utility & Authentication templates are permitted
    const usUtility = checkUSMarketingRestriction("+14155552671", "UTILITY");
    expect(usUtility.restricted).toBe(false);

    const usAuth = checkUSMarketingRestriction("+14155552671", "AUTHENTICATION");
    expect(usAuth.restricted).toBe(false);

    // Non-US marketing is permitted
    const ukMarketing = checkUSMarketingRestriction("+447911123456", "MARKETING");
    expect(ukMarketing.restricted).toBe(false);
  });

  it("should validate 24-hour customer service window", () => {
    const now = new Date();
    expect(isCustomerWindowActive(now)).toBe(true);

    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    expect(isCustomerWindowActive(twoHoursAgo)).toBe(true);

    const twentyFiveHoursAgo = new Date(Date.now() - 25 * 60 * 60 * 1000);
    expect(isCustomerWindowActive(twentyFiveHoursAgo)).toBe(false);

    expect(isCustomerWindowActive(null)).toBe(false);
  });

  it("should provide explanations for Meta error codes", () => {
    expect(META_ERROR_EXPLANATIONS[131049].title).toContain("Ecosystem Engagement");
    expect(META_ERROR_EXPLANATIONS[131047].title).toContain("24-Hour Customer Service Window");
  });
});

