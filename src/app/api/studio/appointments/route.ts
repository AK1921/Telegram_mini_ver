import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const appointments = await prisma.portalAppointment.findMany({
    where: { organizationId: auth.user.organizationId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ appointments });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const {
      customerName = "Telegram Subscriber",
      chatId = "",
      contactId = null,
      serviceName,
      slotDate,
      slotTime,
      notes = "",
      sendToTelegram = false,
    } = await req.json();

    if (!serviceName || !slotDate || !slotTime) {
      return NextResponse.json(
        { error: "Service name, date, and time slot are required" },
        { status: 400 }
      );
    }

    const appointment = await prisma.portalAppointment.create({
      data: {
        organizationId: user.organizationId,
        contactId: contactId || null,
        customerName: String(customerName),
        chatId: chatId ? String(chatId) : null,
        serviceName: String(serviceName),
        slotDate: String(slotDate),
        slotTime: String(slotTime),
        notes: notes ? String(notes) : null,
        status: "CONFIRMED",
      },
    });

    if (sendToTelegram && chatId) {
      const provider = await getTelegramProvider(user.organizationId);
      await provider.sendMessage({
        chatId: String(chatId),
        text: `📅 <b>Appointment Confirmed</b>\n\n• <b>Service:</b> ${serviceName}\n• <b>Date:</b> ${slotDate}\n• <b>Time:</b> ${slotTime}\n${notes ? `• <b>Notes:</b> ${notes}\n` : ""}\nReply here if you need to reschedule.`,
        parseMode: "HTML",
      });
    }

    return NextResponse.json({ success: true, appointment });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to book appointment" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const { id, status } = await req.json();
  if (!id || !status) {
    return NextResponse.json({ error: "Appointment id and status are required" }, { status: 400 });
  }

  const existing = await prisma.portalAppointment.findFirst({
    where: { id, organizationId: auth.user.organizationId },
  });
  if (!existing) return NextResponse.json({ error: "Appointment not found" }, { status: 404 });

  const appointment = await prisma.portalAppointment.update({
    where: { id },
    data: { status },
  });
  return NextResponse.json({ success: true, appointment });
}
