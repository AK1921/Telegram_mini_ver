import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const session = await prisma.telegramUserSession.findUnique({
    where: { userId: auth.user.userId },
    select: {
      id: true,
      phoneNumber: true,
      telegramUserId: true,
      username: true,
      firstName: true,
      lastName: true,
      authMethod: true,
      status: true,
      updatedAt: true,
    },
  });

  const configured = Boolean(process.env.TELEGRAM_API_ID && process.env.TELEGRAM_API_HASH);
  return NextResponse.json({
    configured,
    connected: Boolean(session && session.status === "ACTIVE"),
    account: session && session.status === "ACTIVE" ? session : null,
  });
}

