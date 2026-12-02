import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

const VALID_MODES = ["STANDARD", "RESTAURANT", "APPOINTMENT", "RESEARCH"] as const;

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const row = await prisma.chatbotFlow.findFirst({
    where: {
      organizationId: auth.user.organizationId,
      triggerType: "ACTIVE_BOT_MODE",
    },
  });

  if (!row) {
    return NextResponse.json({ mode: "STANDARD", config: {} });
  }

  try {
    const parsed = JSON.parse(row.nodesJson || "{}");
    return NextResponse.json({
      mode: parsed.mode || "STANDARD",
      config: parsed.config || {},
    });
  } catch {
    return NextResponse.json({ mode: "STANDARD", config: {} });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const { mode = "STANDARD", config = {} } = await req.json();
    const cleanMode = VALID_MODES.includes(mode) ? mode : "STANDARD";

    const existing = await prisma.chatbotFlow.findFirst({
      where: {
        organizationId: user.organizationId,
        triggerType: "ACTIVE_BOT_MODE",
      },
    });

    const payload = JSON.stringify({ mode: cleanMode, config });

    if (existing) {
      await prisma.chatbotFlow.update({
        where: { id: existing.id },
        data: {
          nodesJson: payload,
          isPublished: true,
        },
      });
    } else {
      await prisma.chatbotFlow.create({
        data: {
          organizationId: user.organizationId,
          name: "__ACTIVE_BOT_MODE__",
          triggerType: "ACTIVE_BOT_MODE",
          nodesJson: payload,
          edgesJson: "[]",
          isPublished: true,
        },
      });
    }

    return NextResponse.json({ success: true, mode: cleanMode, config });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to save bot mode" }, { status: 500 });
  }
}

