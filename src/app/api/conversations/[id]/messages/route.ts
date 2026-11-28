import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { isCustomerWindowActive } from "@/lib/whatsapp/pricing";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const conversation = await prisma.conversation.findFirst({
    where: { id: params.id, organizationId: user.organizationId },
    include: {
      contact: true,
      assignedUser: { select: { id: true, name: true, email: true } },
    },
  });

  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  const rawMessages = await prisma.message.findMany({
    where: { conversationId: conversation.id },
    include: {
      statusEvents: {
        select: { rawPayloadJson: true },
        take: 1,
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const messages = rawMessages.map((m) => {
    let replyToBody: string | null = null;
    try {
      const parsed = JSON.parse(m.statusEvents?.[0]?.rawPayloadJson || "{}");
      if (parsed.replyToBody) replyToBody = parsed.replyToBody;
    } catch {}
    const { statusEvents, ...rest } = m;
    return { ...rest, replyToBody };
  });

  // Mark unread messages as read
  if (conversation.unreadCount > 0) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { unreadCount: 0 },
    });
  }

  const isWindowActive = isCustomerWindowActive(conversation.lastInboundAt);
  let hoursRemaining = 0;
  if (conversation.lastInboundAt && isWindowActive) {
    const elapsed = (Date.now() - new Date(conversation.lastInboundAt).getTime()) / (1000 * 60 * 60);
    hoursRemaining = Math.max(0, Number((24 - elapsed).toFixed(1)));
  }

  return NextResponse.json({
    conversation: {
      ...conversation,
      is24hWindowActive: isWindowActive,
      hoursRemaining,
    },
    messages,
  });
}

// Inbound simulation test helper (lets user simulate customer reply right inside chat)
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const { text } = await req.json();
  if (!text) {
    return NextResponse.json({ error: "Text is required" }, { status: 400 });
  }

  const conv = await prisma.conversation.findFirst({
    where: { id: params.id, organizationId: user.organizationId },
    include: { contact: true },
  });

  if (!conv) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  // Create simulated inbound customer message & reopen 24h window!
  const now = new Date();
  const msg = await prisma.message.create({
    data: {
      organizationId: user.organizationId,
      conversationId: conv.id,
      contactId: conv.contactId,
      direction: "INBOUND",
      type: "TEXT",
      body: text,
      status: "READ",
      isInside24hWindow: true,
      createdAt: now,
    },
  });

  await prisma.conversation.update({
    where: { id: conv.id },
    data: {
      lastMessageAt: now,
      lastInboundAt: now,
      status: "OPEN",
    },
  });

  return NextResponse.json({ success: true, message: msg });
}

