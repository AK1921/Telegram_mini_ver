import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const { email, newPassword, confirmPassword } = await req.json();

    const dbUser = await prisma.user.findUnique({ where: { id: user.userId } });
    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const updates: { email?: string; passwordHash?: string } = {};

    if (email && String(email).trim().toLowerCase() !== dbUser.email) {
      const nextEmail = String(email).trim().toLowerCase();
      const taken = await prisma.user.findUnique({ where: { email: nextEmail } });
      if (taken) {
        return NextResponse.json({ error: "That email is already in use" }, { status: 400 });
      }
      updates.email = nextEmail;
    }

    if (newPassword || confirmPassword) {
      if (String(newPassword) !== String(confirmPassword)) {
        return NextResponse.json({ error: "New password and confirm password do not match" }, { status: 400 });
      }
      if (String(newPassword).length < 6) {
        return NextResponse.json({ error: "New password must be at least 6 characters" }, { status: 400 });
      }
      updates.passwordHash = await bcrypt.hash(String(newPassword), 10);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "Provide a new email or new password to update" }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: dbUser.id },
      data: updates,
      select: { id: true, email: true, name: true, role: true },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: updated.email,
        action: "ASSISTANT_UPDATE_CREDENTIALS",
        entityType: "USER",
        entityId: updated.id,
        detailsJson: JSON.stringify({
          emailChanged: Boolean(updates.email),
          passwordChanged: Boolean(updates.passwordHash),
        }),
      },
    });

    return NextResponse.json({
      success: true,
      user: updated,
      message: "Portal credentials updated successfully!",
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to update credentials" }, { status: 500 });
  }
}

