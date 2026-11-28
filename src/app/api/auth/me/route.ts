import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const sessionUser = await getSessionUser(req);
  if (!sessionUser) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: sessionUser.userId },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
          phoneQualityRating: true,
          messagingLimitTier: true,
          walletBalance: true,
          currency: true,
          whatsappConfig: {
            select: {
              isLiveMode: true,
              displayPhoneNumber: true,
              apiVersion: true,
            },
          },
          telegramConfig: {
            select: {
              isLiveMode: true,
              botUsername: true,
              botFirstName: true,
              botId: true,
              usePolling: true,
              defaultChatId: true,
              webhookUrl: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ user: null }, { status: 404 });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organization: user.organization,
    },
  });
}

