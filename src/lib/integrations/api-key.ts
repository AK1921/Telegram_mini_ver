import crypto from "crypto";
import { NextRequest } from "next/server";
import prisma from "../prisma";

export function generateIntegrationApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const rawKey = `tg_live_${randomPart}`;
  const keyPrefix = rawKey.slice(0, 14) + "...";
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export async function authenticateIntegrationRequest(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const xApiKey = req.headers.get("x-api-key");

  let rawKey = "";
  if (authHeader && authHeader.startsWith("Bearer ")) {
    rawKey = authHeader.slice(7).trim();
  } else if (xApiKey) {
    rawKey = xApiKey.trim();
  }

  if (!rawKey) return null;

  const keyHash = hashApiKey(rawKey);
  const keyRecord = await prisma.integrationApiKey.findUnique({
    where: { keyHash },
    include: { organization: true },
  });

  if (!keyRecord || !keyRecord.isActive) return null;

  await prisma.integrationApiKey.update({
    where: { id: keyRecord.id },
    data: { lastUsedAt: new Date() },
  });

  return keyRecord;
}

