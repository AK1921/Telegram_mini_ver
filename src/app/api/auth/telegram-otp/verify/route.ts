import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { signAccessToken } from "@/lib/jwt";
import { encryptSecret } from "@/lib/crypto";
import { verifyPublicPhoneCode, verifyPublic2FA } from "@/lib/telegram/mtproto-auth";

export async function POST(req: NextRequest) {
  try {
    const { authId, code, password, is2FA, name } = await req.json();
    if (!authId) {
      return NextResponse.json({ error: "Missing verification session (authId)" }, { status: 400 });
    }

    let tgUser: {
      id: string;
      username: string;
      firstName: string;
      lastName: string;
      phone: string;
      sessionString: string;
    };

    if (is2FA) {
      if (!password) {
        return NextResponse.json({ error: "Two-step verification password is required" }, { status: 400 });
      }
      const res = await verifyPublic2FA(String(authId), String(password));
      tgUser = res.telegramUser;
    } else {
      if (!code) {
        return NextResponse.json({ error: "Telegram verification code is required" }, { status: 400 });
      }
      const res = await verifyPublicPhoneCode(String(authId), String(code));
      if (res.requires2FA) {
        return NextResponse.json({ success: true, requires2FA: true });
      }
      tgUser = res.telegramUser!;
    }

    const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" } });
    if (!org) {
      return NextResponse.json({ error: "No organization configured" }, { status: 404 });
    }

    // Find existing user linked to this Telegram ID, or auto-register as AGENT
    let user = await prisma.user.findFirst({
      where: { telegramChatId: tgUser.id },
      include: { organization: true },
    });

    if (!user) {
      const displayName =
        String(name || "").trim() ||
        [tgUser.firstName, tgUser.lastName].filter(Boolean).join(" ") ||
        tgUser.username ||
        `Telegram User ${tgUser.id.slice(-4)}`;
      const syntheticEmail = `tg_${tgUser.id}@telegram.local`;
      const randomHash = await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10);

      user = await prisma.user.upsert({
        where: { email: syntheticEmail },
        update: { telegramChatId: tgUser.id, name: displayName },
        create: {
          email: syntheticEmail,
          passwordHash: randomHash,
          name: displayName,
          role: "AGENT",
          telegramChatId: tgUser.id,
          organizationId: org.id,
        },
        include: { organization: true },
      });
    }

    // Also store the encrypted MTProto session so the user is connected immediately
    if (tgUser.sessionString) {
      await prisma.telegramUserSession.upsert({
        where: { userId: user.id },
        update: {
          organizationId: user.organizationId,
          phoneNumber: tgUser.phone || null,
          telegramUserId: tgUser.id,
          username: tgUser.username || null,
          firstName: tgUser.firstName || null,
          lastName: tgUser.lastName || null,
          sessionEncrypted: encryptSecret(tgUser.sessionString),
          authMethod: "PHONE",
          status: "ACTIVE",
        },
        create: {
          userId: user.id,
          organizationId: user.organizationId,
          phoneNumber: tgUser.phone || null,
          telegramUserId: tgUser.id,
          username: tgUser.username || null,
          firstName: tgUser.firstName || null,
          lastName: tgUser.lastName || null,
          sessionEncrypted: encryptSecret(tgUser.sessionString),
          authMethod: "PHONE",
          status: "ACTIVE",
        },
      });
    }

    const tokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role as "OWNER" | "ADMIN" | "AGENT",
      organizationId: user.organizationId,
      name: user.name,
    };

    const accessToken = signAccessToken(tokenPayload);

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.id,
        userEmail: user.email,
        action: "TELEGRAM_OTP_LOGIN",
        entityType: "USER",
        entityId: user.id,
        detailsJson: JSON.stringify({ role: user.role, telegramUserId: tgUser.id }),
      },
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        organizationId: user.organizationId,
        organizationName: user.organization.name,
      },
      accessToken,
    });

    response.cookies.set("wa_token", accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 8,
      path: "/",
    });

    return response;
  } catch (err: any) {
    console.error("[TELEGRAM OTP VERIFY ERROR]", err);
    return NextResponse.json(
      { error: err?.errorMessage || err?.message || "Verification failed" },
      { status: 400 }
    );
  }
}
