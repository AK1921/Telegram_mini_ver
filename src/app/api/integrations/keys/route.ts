import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { generateIntegrationApiKey } from "@/lib/integrations/api-key";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const rows = await prisma.integrationApiKey.findMany({
    where: { organizationId: user.organizationId, isActive: true },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      keyEncrypted: true,
      defaultChatId: true,
      isActive: true,
      lastUsedAt: true,
      createdBy: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const keys = rows.map((r) => ({
    id: r.id,
    name: r.name,
    keyPrefix: r.keyPrefix,
    apiKey: r.keyEncrypted ? decryptSecret(r.keyEncrypted) : null,
    defaultChatId: r.defaultChatId,
    isActive: r.isActive,
    lastUsedAt: r.lastUsedAt,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
  }));

  return NextResponse.json({ keys });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { name, defaultChatId } = body;

    if (!name || String(name).trim().length < 2) {
      return NextResponse.json({ error: "Integration name is required (min 2 chars)" }, { status: 400 });
    }

    const { rawKey, keyPrefix, keyHash } = generateIntegrationApiKey();

    const record = await prisma.integrationApiKey.create({
      data: {
        organizationId: user.organizationId,
        name: String(name).trim(),
        keyPrefix,
        keyHash,
        keyEncrypted: encryptSecret(rawKey),
        defaultChatId: defaultChatId ? String(defaultChatId).trim() : null,
        createdBy: user.email,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "CREATE_INTEGRATION_KEY",
        entityType: "INTEGRATION_API_KEY",
        entityId: record.id,
        detailsJson: JSON.stringify({ name: record.name, keyPrefix: record.keyPrefix }),
      },
    });

    return NextResponse.json({
      success: true,
      apiKey: rawKey,
      key: {
        id: record.id,
        name: record.name,
        keyPrefix: record.keyPrefix,
        apiKey: rawKey,
        defaultChatId: record.defaultChatId,
        isActive: record.isActive,
        createdAt: record.createdAt,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to create API key" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Key id is required" }, { status: 400 });
  }

  await prisma.integrationApiKey.deleteMany({
    where: { id, organizationId: user.organizationId },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.userId,
      userEmail: user.email,
      action: "DELETE_INTEGRATION_KEY",
      entityType: "INTEGRATION_API_KEY",
      entityId: id,
    },
  });

  return NextResponse.json({ success: true });
}
