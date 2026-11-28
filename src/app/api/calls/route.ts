import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const calls = await prisma.call.findMany({
    where: { organizationId: user.organizationId },
    include: { contact: { select: { name: true, phoneNumber: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ calls });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const { contactId, direction = "OUTBOUND", durationSeconds = 45, status = "COMPLETED", notes } = await req.json();

    const contact = await prisma.contact.findFirst({
      where: { id: contactId, organizationId: user.organizationId },
    });

    if (!contact) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    const org = await prisma.organization.findUnique({
      where: { id: user.organizationId },
      include: { whatsappConfig: true },
    });

    const businessNumber = org?.whatsappConfig?.displayPhoneNumber || "+1 (555) 234-5678";

    const call = await prisma.call.create({
      data: {
        organizationId: user.organizationId,
        contactId: contact.id,
        direction,
        status,
        durationSeconds: Number(durationSeconds),
        callerNumber: direction === "OUTBOUND" ? businessNumber : contact.phoneNumber,
        calleeNumber: direction === "OUTBOUND" ? contact.phoneNumber : businessNumber,
        notes: notes || "Voice call session initiated via WhatsApp Calling API.",
      },
    });

    return NextResponse.json({ success: true, call });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

