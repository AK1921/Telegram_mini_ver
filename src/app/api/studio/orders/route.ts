import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function GET(req: NextRequest) {
  const orderId = new URL(req.url).searchParams.get("id");
  if (orderId) {
    // Public checkout lookup by order ID (for Telegram subscriber checkout link)
    const order = await prisma.portalOrder.findUnique({ where: { id: orderId } });
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json({ order });
  }

  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const orders = await prisma.portalOrder.findMany({
    where: { organizationId: auth.user.organizationId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ orders });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const {
      customerName = "Telegram Customer",
      chatId = "",
      contactId = null,
      items = [],
      currency = "INR",
      paymentMethod = "UPI",
      sendToTelegram = false,
      appBaseUrl = "",
    } = await req.json();

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Select at least one dish/item" }, { status: 400 });
    }

    const totalAmount = items.reduce(
      (sum: number, item: any) => sum + Number(item.price || 0) * Math.max(1, Number(item.qty || 1)),
      0
    );

    const order = await prisma.portalOrder.create({
      data: {
        organizationId: user.organizationId,
        contactId: contactId || null,
        customerName: String(customerName),
        chatId: chatId ? String(chatId) : null,
        itemsJson: JSON.stringify(items),
        totalAmount,
        currency,
        paymentMethod,
        paymentStatus: "PENDING",
        orderStatus: "NEW",
      },
    });

    if (sendToTelegram && chatId) {
      const provider = await getTelegramProvider(user.organizationId);
      const lines = items
        .map((it: any) => `• ${it.name} × ${it.qty || 1} — ${currency} ${Number(it.price) * (it.qty || 1)}`)
        .join("\n");
      const base = (process.env.NEXT_PUBLIC_APP_URL || appBaseUrl || "http://localhost:3000").replace(/\/$/, "");
      const payUrl = `${base}/checkout/${order.id}`;
      const isHttps = base.startsWith("https://");
      const text = `🍽️ <b>New Restaurant Order #${order.id.slice(-6).toUpperCase()}</b>\n\n${lines}\n\n<b>Total: ${currency} ${totalAmount.toFixed(2)}</b>\n\nTap below to pay online:${isHttps ? "" : `\n${payUrl}`}`;
      await provider.sendMessage({
        chatId: String(chatId),
        text,
        parseMode: "HTML",
        buttons: isHttps
          ? [[{ text: `💳 Pay ${currency} ${totalAmount.toFixed(2)} Online`, url: payUrl }]]
          : undefined,
      });
    }

    return NextResponse.json({ success: true, order });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to create order" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { id, paymentMethod, paymentStatus, orderStatus } = await req.json();
    if (!id) return NextResponse.json({ error: "Order id is required" }, { status: 400 });

    const existing = await prisma.portalOrder.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });

    const updated = await prisma.portalOrder.update({
      where: { id },
      data: {
        ...(paymentMethod ? { paymentMethod } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(orderStatus ? { orderStatus } : {}),
      },
    });

    // Notify subscriber on Telegram when payment completes
    if (paymentStatus === "PAID" && existing.paymentStatus !== "PAID" && existing.chatId) {
      try {
        const provider = await getTelegramProvider(existing.organizationId);
        await provider.sendMessage({
          chatId: existing.chatId,
          text: `✅ <b>Payment Confirmed!</b>\n\nOrder #${existing.id.slice(-6).toUpperCase()} (${existing.currency} ${existing.totalAmount.toFixed(2)}) paid via <b>${updated.paymentMethod}</b>.\nThank you for your order!`,
          parseMode: "HTML",
        });
      } catch {}
    }

    return NextResponse.json({ success: true, order: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to update order" }, { status: 500 });
  }
}
