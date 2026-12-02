import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const entries = await prisma.researchEntry.findMany({
    where: { organizationId: auth.user.organizationId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ entries });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const {
      topic,
      answers = {},
      summary = "",
      chatId = "",
      contactId = null,
      sendToTelegram = false,
    } = await req.json();

    if (!topic) {
      return NextResponse.json({ error: "Research topic is required" }, { status: 400 });
    }

    const computedSummary =
      summary ||
      Object.entries(answers)
        .filter(([, v]) => String(v || "").trim())
        .map(([k, v]) => `${k}: ${v}`)
        .join(" | ");

    const entry = await prisma.researchEntry.create({
      data: {
        organizationId: user.organizationId,
        contactId: contactId || null,
        chatId: chatId ? String(chatId) : null,
        topic: String(topic),
        answersJson: JSON.stringify(answers),
        summary: computedSummary,
      },
    });

    if (sendToTelegram && chatId) {
      const provider = await getTelegramProvider(user.organizationId);
      const details = Object.entries(answers)
        .map(([k, v]) => `• <b>${k}:</b> ${v}`)
        .join("\n");
      await provider.sendMessage({
        chatId: String(chatId),
        text: `📊 <b>Research Summary: ${topic}</b>\n\n${details || computedSummary}`,
        parseMode: "HTML",
      });
    }

    return NextResponse.json({ success: true, entry });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to save research entry" }, { status: 500 });
  }
}
