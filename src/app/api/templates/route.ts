import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider-factory";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const url = new URL(req.url);
  const category = url.searchParams.get("category");
  const status = url.searchParams.get("status");
  const search = url.searchParams.get("search") || "";

  const where: any = { organizationId: user.organizationId };
  if (category) where.category = category;
  if (status) where.status = status;
  if (search) {
    where.name = { contains: search };
  }

  const templates = await prisma.template.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { messages: true, campaigns: true } },
    },
  });

  return NextResponse.json({ templates });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { name, category, language, components } = body;

    // Validate template name (lowercase letters, numbers, underscores only)
    if (!name || !/^[a-z0-9_]{1,512}$/.test(name)) {
      return NextResponse.json(
        {
          error:
            "Invalid template name: Name must contain only lowercase alphanumeric characters and underscores, max 512 chars.",
        },
        { status: 400 }
      );
    }

    if (!["MARKETING", "UTILITY", "AUTHENTICATION"].includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    // Call WhatsApp Provider to submit template to Meta / Mock layer
    const provider = await getWhatsAppProvider(user.organizationId);
    const providerResult = await provider.createTemplate({
      name,
      category,
      language: language || "en_US",
      components: components || [],
    });

    const template = await prisma.template.create({
      data: {
        organizationId: user.organizationId,
        name,
        category,
        language: language || "en_US",
        status: providerResult.status || "APPROVED",
        metaTemplateId: providerResult.id,
        componentsJson: JSON.stringify(components || []),
      },
    });

    // Save initial version
    await prisma.templateVersion.create({
      data: {
        templateId: template.id,
        versionNumber: 1,
        componentsJson: template.componentsJson,
        status: template.status,
      },
    });

    // Record audit log
    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "CREATE_TEMPLATE",
        entityType: "TEMPLATE",
        entityId: template.id,
        detailsJson: JSON.stringify({ name, category, language }),
      },
    });

    return NextResponse.json({ success: true, template });
  } catch (error: any) {
    console.error("Template creation error:", error);
    return NextResponse.json({ error: error.message || "Failed to create template" }, { status: 500 });
  }
}

