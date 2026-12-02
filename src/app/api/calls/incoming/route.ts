import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
  const call = await prisma.call.findFirst({
    where: {
      organizationId: auth.user.organizationId,
      direction: "INBOUND",
      status: "RINGING",
      createdAt: { gte: twoMinutesAgo },
    },
    include: {
      contact: { select: { id: true, name: true, phoneNumber: true, telegramChatId: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!call) {
    return NextResponse.json({ incomingCall: null });
  }

  // Parse roomId & mode from notes ("INBOUND_CALL|room=...|mode=...")
  const notes = call.notes || "";
  const roomMatch = notes.match(/room=([^|]+)/);
  const modeMatch = notes.match(/mode=([^|]+)/);

  return NextResponse.json({
    incomingCall: {
      id: call.id,
      roomId: roomMatch?.[1] || `call-${call.id.slice(-6)}`,
      mode: modeMatch?.[1] === "VIDEO" ? "VIDEO" : "VOICE",
      contactId: call.contactId,
      contactName: call.contact?.name || "Telegram Subscriber",
      createdAt: call.createdAt,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const { callId, action } = await req.json();
  if (!callId || !["ACCEPT", "DECLINE"].includes(action)) {
    return NextResponse.json({ error: "callId and valid action (ACCEPT/DECLINE) required" }, { status: 400 });
  }

  const call = await prisma.call.findFirst({
    where: { id: callId, organizationId: auth.user.organizationId },
    include: { contact: true },
  });
  if (!call) return NextResponse.json({ error: "Call not found" }, { status: 404 });

  const updated = await prisma.call.update({
    where: { id: call.id },
    data: { status: action === "ACCEPT" ? "CONNECTED" : "MISSED" },
  });

  if (action === "DECLINE" && call.contact?.telegramChatId) {
    try {
      const provider = await getTelegramProvider(auth.user.organizationId);
      await provider.sendMessage({
        chatId: call.contact.telegramChatId,
        text: "📵 The support agent is unavailable right now. Please leave a message here and we will call you back shortly.",
      });
    } catch {}
  }

  return NextResponse.json({ success: true, call: updated });
}

