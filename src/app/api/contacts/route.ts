import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const url = new URL(req.url);
  const search = url.searchParams.get("search") || "";
  const optIn = url.searchParams.get("optIn");

  const where: any = { organizationId: user.organizationId };
  if (optIn) where.optInStatus = optIn;
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { phoneNumber: { contains: search } },
      { telegramChatId: { contains: search } },
      { telegramUsername: { contains: search } },
      { email: { contains: search } },
    ];
  }

  const contacts = await prisma.contact.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      groupMemberships: {
        include: { group: true },
      },
    },
  });

  const groups = await prisma.contactGroup.findMany({
    where: { organizationId: user.organizationId },
    include: { _count: { select: { members: true } } },
  });

  const tgConfig = await prisma.telegramConfig.findUnique({
    where: { organizationId: user.organizationId },
    select: { botUsername: true },
  });

  return NextResponse.json({
    contacts,
    groups,
    botUsername: tgConfig?.botUsername || "",
  });
}

export async function POST(req: NextRequest) {
  // Allow OWNER, ADMIN, and AGENT to create/save contacts!
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const {
      name,
      phoneNumber,
      telegramChatId,
      telegramUsername,
      email,
      optInStatus,
      tags,
      groupId,
      countryCode = "+91",
    } = body;

    if (!name || (!phoneNumber && !telegramChatId)) {
      return NextResponse.json(
        { error: "Name and Telegram Chat ID (or phone number) are required" },
        { status: 400 }
      );
    }

    let clean = "";
    if (telegramChatId) {
      clean = `tg:${String(telegramChatId).trim()}`;
    } else {
      clean = String(phoneNumber).replace(/[^\d+]/g, "");
      if (!clean.startsWith("+")) {
        const codeClean = String(countryCode).replace(/[^\d+]/g, "");
        const prefix = codeClean.startsWith("+") ? codeClean : `+${codeClean}`;
        clean = `${prefix}${clean}`;
      }
    }

    const contact = await prisma.contact.upsert({
      where: {
        organizationId_phoneNumber: {
          organizationId: user.organizationId,
          phoneNumber: clean,
        },
      },
      update: {
        name,
        telegramChatId: telegramChatId ? String(telegramChatId).trim() : undefined,
        telegramUsername: telegramUsername ? String(telegramUsername).replace(/^@/, "").trim() : undefined,
        channel: telegramChatId ? "TELEGRAM" : undefined,
        email: email || null,
        optInStatus: optInStatus || "OPTED_IN",
        tagsJson: JSON.stringify(tags || []),
      },
      create: {
        organizationId: user.organizationId,
        name,
        phoneNumber: clean,
        telegramChatId: telegramChatId ? String(telegramChatId).trim() : null,
        telegramUsername: telegramUsername ? String(telegramUsername).replace(/^@/, "").trim() : null,
        channel: telegramChatId ? "TELEGRAM" : "TELEGRAM",
        email: email || null,
        optInStatus: optInStatus || "OPTED_IN",
        tagsJson: JSON.stringify(tags || []),
      },
    });

    if (groupId) {
      await prisma.contactGroupMember.upsert({
        where: { contactId_groupId: { contactId: contact.id, groupId } },
        update: {},
        create: { contactId: contact.id, groupId },
      });
    }

    // If Telegram Chat ID is already linked, ensure a Shared Inbox conversation exists
    if (contact.telegramChatId) {
      await prisma.conversation.upsert({
        where: {
          organizationId_contactId: {
            organizationId: user.organizationId,
            contactId: contact.id,
          },
        },
        update: {},
        create: {
          organizationId: user.organizationId,
          contactId: contact.id,
          status: "OPEN",
        },
      });
    }

    const tgConfig = await prisma.telegramConfig.findUnique({
      where: { organizationId: user.organizationId },
      select: { botUsername: true },
    });

    const inviteLink = tgConfig?.botUsername
      ? `https://t.me/${tgConfig.botUsername}?start=link_${contact.id}`
      : "";

    return NextResponse.json({
      success: true,
      contact,
      telegramLinked: Boolean(contact.telegramChatId),
      inviteLink,
    });
  } catch (error: any) {
    console.error("[CONTACT CREATE ERROR]", error);
    return NextResponse.json({ error: error.message || "Failed to save contact" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const id = req.nextUrl.searchParams.get("id");
  const idsParam = req.nextUrl.searchParams.get("ids");
  const ids = idsParam ? idsParam.split(",").filter(Boolean) : id ? [id] : [];

  if (ids.length === 0) {
    return NextResponse.json({ error: "Subscriber id(s) required" }, { status: 400 });
  }

  await prisma.contact.deleteMany({
    where: {
      id: { in: ids },
      organizationId: user.organizationId,
    },
  });

  return NextResponse.json({ success: true, deletedCount: ids.length });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { id, name, phoneNumber, telegramChatId, telegramUsername, email, optInStatus } = body;

    if (!id || !String(name || "").trim()) {
      return NextResponse.json({ error: "Subscriber id and name are required" }, { status: 400 });
    }

    const existing = await prisma.contact.findFirst({
      where: { id: String(id), organizationId: user.organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Subscriber not found" }, { status: 404 });
    }

    const updated = await prisma.contact.update({
      where: { id: existing.id },
      data: {
        name: String(name).trim(),
        ...(phoneNumber !== undefined ? { phoneNumber: String(phoneNumber).trim() || existing.phoneNumber } : {}),
        ...(telegramChatId !== undefined
          ? { telegramChatId: String(telegramChatId).trim() || null }
          : {}),
        ...(telegramUsername !== undefined
          ? { telegramUsername: String(telegramUsername).replace(/^@/, "").trim() || null }
          : {}),
        ...(email !== undefined ? { email: String(email).trim() || null } : {}),
        ...(optInStatus !== undefined ? { optInStatus: String(optInStatus) } : {}),
      },
    });

    return NextResponse.json({ success: true, contact: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Failed to update subscriber" }, { status: 500 });
  }
}
