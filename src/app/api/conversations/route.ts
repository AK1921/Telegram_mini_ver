import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { isCustomerWindowActive } from "@/lib/whatsapp/pricing";
import { ensureTelegramAutoPoller } from "@/lib/telegram/auto-poller";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  ensureTelegramAutoPoller();

  const conversations = await prisma.conversation.findMany({
    where: { organizationId: user.organizationId },
    include: {
      contact: true,
      assignedUser: { select: { id: true, name: true, email: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { lastMessageAt: "desc" },
  });

  const formatted = conversations.map((c) => {
    const isWindowActive = isCustomerWindowActive(c.lastInboundAt);
    let hoursRemaining = 0;
    if (c.lastInboundAt && isWindowActive) {
      const elapsed = (Date.now() - new Date(c.lastInboundAt).getTime()) / (1000 * 60 * 60);
      hoursRemaining = Math.max(0, Number((24 - elapsed).toFixed(1)));
    }

    return {
      id: c.id,
      contactId: c.contactId,
      contactName: c.contact.name,
      contactPhone: c.contact.phoneNumber,
      telegramChatId: c.contact.telegramChatId,
      telegramUsername: c.contact.telegramUsername,
      optInStatus: c.contact.optInStatus,
      status: c.status,
      unreadCount: c.unreadCount,
      lastMessage: c.messages[0]?.body || "",
      lastMessageAt: c.lastMessageAt,
      lastInboundAt: c.lastInboundAt,
      is24hWindowActive: isWindowActive,
      hoursRemaining,
      assignedUser: c.assignedUser,
    };
  });

  return NextResponse.json({ conversations: formatted });
}

