import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  await prisma.telegramUserSession.updateMany({
    where: { userId: auth.user.userId },
    data: {
      status: "DISCONNECTED",
      sessionEncrypted: "",
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.user.organizationId,
      userId: auth.user.userId,
      action: "TELEGRAM_ACCOUNT_DISCONNECTED",
      entityType: "TELEGRAM_SESSION",
      detailsJson: JSON.stringify({ userId: auth.user.userId }),
    },
  });

  return NextResponse.json({ success: true });
}

