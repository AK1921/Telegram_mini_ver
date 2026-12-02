import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

const VALID_SIGNALS = ["OFFER", "ANSWER", "ICE", "ACCEPT", "REJECT", "END"];

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const roomId = url.searchParams.get("roomId");
  const afterId = url.searchParams.get("after");
  if (!roomId) {
    return NextResponse.json({ error: "roomId is required" }, { status: 400 });
  }

  const signals = await prisma.callSignal.findMany({
    where: {
      roomId,
      ...(afterId ? { createdAt: { gt: new Date(Number(afterId) || 0) } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 100,
  });

  return NextResponse.json({ signals });
}

export async function POST(req: NextRequest) {
  try {
    const { roomId, senderRole = "PORTAL", signalType, payload = {} } = await req.json();
    if (!roomId || !signalType || !VALID_SIGNALS.includes(signalType)) {
      return NextResponse.json({ error: "Invalid roomId or signalType" }, { status: 400 });
    }

    const signal = await prisma.callSignal.create({
      data: {
        roomId: String(roomId),
        senderRole: senderRole === "SUBSCRIBER" ? "SUBSCRIBER" : "PORTAL",
        signalType,
        payloadJson: JSON.stringify(payload),
      },
    });

    return NextResponse.json({ success: true, signal });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to send call signal" }, { status: 500 });
  }
}

