import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAuth } from "@/lib/auth-server";
import { signAccessToken } from "@/lib/jwt";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const [org, profile] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { id: true, name: true, slug: true },
    }),
    prisma.user.findUnique({
      where: { id: user.userId },
      select: { id: true, name: true, email: true, role: true, phoneNumber: true },
    }),
  ]);

  const teamUsers =
    user.role === "OWNER"
      ? await prisma.user.findMany({
          where: { organizationId: user.organizationId },
          select: { id: true, name: true, email: true, role: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        })
      : [];

  return NextResponse.json({ organization: org, profile, users: teamUsers });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const { action } = body;

    if (action === "update_profile") {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phoneNumber = body.phoneNumber !== undefined ? String(body.phoneNumber || "").trim() : undefined;

      if (name.length < 2 || !email.includes("@")) {
        return NextResponse.json({ error: "Valid name (min 2 chars) and email are required" }, { status: 400 });
      }

      if (email !== user.email.toLowerCase()) {
        const taken = await prisma.user.findUnique({ where: { email } });
        if (taken && taken.id !== user.userId) {
          return NextResponse.json({ error: "That email is already in use" }, { status: 400 });
        }
      }

      const updated = await prisma.user.update({
        where: { id: user.userId },
        data: {
          name,
          email,
          ...(phoneNumber !== undefined ? { phoneNumber: phoneNumber || null } : {}),
        },
        select: { id: true, name: true, email: true, role: true, phoneNumber: true, organizationId: true },
      });

      await prisma.auditLog.create({
        data: {
          organizationId: user.organizationId,
          userId: user.userId,
          userEmail: updated.email,
          action: "UPDATE_PROFILE",
          entityType: "USER",
          entityId: updated.id,
          detailsJson: JSON.stringify({ name: updated.name, email: updated.email }),
        },
      });

      const newToken = signAccessToken({
        userId: updated.id,
        email: updated.email,
        role: updated.role as "OWNER" | "ADMIN" | "AGENT",
        organizationId: updated.organizationId,
        name: updated.name,
      });

      const res = NextResponse.json({ success: true, profile: updated });
      res.cookies.set("wa_token", newToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 8,
        path: "/",
      });
      return res;
    }

    if (action === "update_company") {
      if (user.role !== "OWNER") {
        return NextResponse.json({ error: "Only Owner can update company name" }, { status: 403 });
      }
      const name = String(body.companyName || "").trim();
      if (name.length < 2) {
        return NextResponse.json({ error: "Company name must be at least 2 characters" }, { status: 400 });
      }
      const org = await prisma.organization.update({
        where: { id: user.organizationId },
        data: { name },
        select: { id: true, name: true, slug: true },
      });
      await prisma.auditLog.create({
        data: {
          organizationId: user.organizationId,
          userId: user.userId,
          userEmail: user.email,
          action: "UPDATE_COMPANY_NAME",
          entityType: "ORGANIZATION",
          entityId: org.id,
          detailsJson: JSON.stringify({ name: org.name }),
        },
      });
      return NextResponse.json({ success: true, organization: org });
    }

    if (action === "change_password") {
      const { currentPassword, newPassword } = body;
      if (!currentPassword || !newPassword || String(newPassword).length < 6) {
        return NextResponse.json(
          { error: "Current password and a new password (min 6 chars) are required" },
          { status: 400 }
        );
      }
      const dbUser = await prisma.user.findUnique({ where: { id: user.userId } });
      if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

      const valid = await bcrypt.compare(String(currentPassword), dbUser.passwordHash);
      if (!valid) {
        return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
      }

      const passwordHash = await bcrypt.hash(String(newPassword), 10);
      await prisma.user.update({ where: { id: dbUser.id }, data: { passwordHash } });

      await prisma.auditLog.create({
        data: {
          organizationId: user.organizationId,
          userId: user.userId,
          userEmail: user.email,
          action: "CHANGE_PASSWORD",
          entityType: "USER",
          entityId: dbUser.id,
        },
      });
      return NextResponse.json({ success: true });
    }

    if (action === "create_user") {
      if (user.role !== "OWNER") {
        return NextResponse.json({ error: "Only Owner can add team logins" }, { status: 403 });
      }
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role === "ADMIN" ? "ADMIN" : "AGENT";

      if (!name || !email || password.length < 6) {
        return NextResponse.json({ error: "Name, email, and password (min 6 chars) are required" }, { status: 400 });
      }

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return NextResponse.json({ error: "A user with this email already exists" }, { status: 400 });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const created = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role,
          organizationId: user.organizationId,
        },
        select: { id: true, name: true, email: true, role: true, createdAt: true },
      });

      await prisma.auditLog.create({
        data: {
          organizationId: user.organizationId,
          userId: user.userId,
          userEmail: user.email,
          action: "CREATE_TEAM_USER",
          entityType: "USER",
          entityId: created.id,
          detailsJson: JSON.stringify({ email: created.email, role: created.role }),
        },
      });
      return NextResponse.json({ success: true, user: created });
    }

    if (action === "reset_user_password") {
      if (user.role !== "OWNER") {
        return NextResponse.json({ error: "Only Owner can reset team passwords" }, { status: 403 });
      }
      const { targetUserId, newPassword } = body;
      if (!targetUserId || !newPassword || String(newPassword).length < 6) {
        return NextResponse.json({ error: "Target user and new password (min 6 chars) are required" }, { status: 400 });
      }
      const passwordHash = await bcrypt.hash(String(newPassword), 10);
      await prisma.user.updateMany({
        where: { id: targetUserId, organizationId: user.organizationId },
        data: { passwordHash },
      });
      return NextResponse.json({ success: true });
    }

    if (action === "delete_user") {
      if (user.role !== "OWNER") {
        return NextResponse.json({ error: "Only Owner can remove team logins" }, { status: 403 });
      }
      const { targetUserId } = body;
      if (!targetUserId || targetUserId === user.userId) {
        return NextResponse.json({ error: "Cannot delete your own Owner account" }, { status: 400 });
      }
      await prisma.user.deleteMany({
        where: { id: targetUserId, organizationId: user.organizationId, role: { not: "OWNER" } },
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Settings update failed" }, { status: 500 });
  }
}

