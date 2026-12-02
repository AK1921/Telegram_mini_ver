import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { validateWorkflowGraph } from "@/lib/telegram/workflow-engine";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const flows = await prisma.chatbotFlow.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ flows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { name, triggerType, triggerKeyword, nodes, edges, isPublished } = body;

    if (isPublished) {
      const check = validateWorkflowGraph(nodes || []);
      if (!check.valid) {
        return NextResponse.json({ error: check.errors[0], validationErrors: check.errors }, { status: 400 });
      }
    }

    const flow = await prisma.chatbotFlow.create({
      data: {
        organizationId: user.organizationId,
        name: name || "New Telegram Bot Flow",
        triggerType: triggerType || "KEYWORD",
        triggerKeyword: triggerKeyword || null,
        nodesJson: JSON.stringify(nodes || []),
        edgesJson: JSON.stringify(edges || []),
        isPublished: Boolean(isPublished),
      },
    });

    return NextResponse.json({ success: true, flow });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { id, name, triggerType, triggerKeyword, nodes, isPublished } = body;
    if (!id) {
      return NextResponse.json({ error: "Flow id is required" }, { status: 400 });
    }

    const updated = await prisma.chatbotFlow.updateMany({
      where: { id, organizationId: user.organizationId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(triggerType !== undefined ? { triggerType } : {}),
        ...(triggerKeyword !== undefined ? { triggerKeyword: triggerKeyword || null } : {}),
        ...(nodes !== undefined ? { nodesJson: JSON.stringify(nodes) } : {}),
        ...(isPublished !== undefined ? { isPublished: Boolean(isPublished) } : {}),
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      return NextResponse.json({ error: "Flow not found" }, { status: 404 });
    }

    const flow = await prisma.chatbotFlow.findUnique({ where: { id } });
    return NextResponse.json({ success: true, flow });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Flow id is required" }, { status: 400 });
  }

  await prisma.chatbotFlow.deleteMany({
    where: { id, organizationId: user.organizationId },
  });

  return NextResponse.json({ success: true });
}
