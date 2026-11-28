import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider-factory";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const template = await prisma.template.findFirst({
    where: { id: params.id, organizationId: user.organizationId },
    include: { versions: { orderBy: { versionNumber: "desc" } } },
  });

  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  return NextResponse.json({ template });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const template = await prisma.template.findFirst({
    where: { id: params.id, organizationId: user.organizationId },
  });

  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  const provider = await getWhatsAppProvider(user.organizationId);
  await provider.deleteTemplate(template.name);

  await prisma.template.delete({
    where: { id: template.id },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.userId,
      userEmail: user.email,
      action: "DELETE_TEMPLATE",
      entityType: "TEMPLATE",
      entityId: template.id,
      detailsJson: JSON.stringify({ name: template.name }),
    },
  });

  return NextResponse.json({ success: true, message: "Template deleted" });
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  // Sync template status from Meta / Mock
  const template = await prisma.template.findFirst({
    where: { id: params.id, organizationId: user.organizationId },
  });

  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  const provider = await getWhatsAppProvider(user.organizationId);
  const statusResult = await provider.syncTemplateStatus(template.name);

  const updated = await prisma.template.update({
    where: { id: template.id },
    data: {
      status: statusResult.status,
      rejectionReason: statusResult.rejectionReason,
    },
  });

  return NextResponse.json({ success: true, template: updated });
}

