import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { startPhoneLogin } from "@/lib/telegram/mtproto-auth";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  try {
    const { phoneNumber } = await req.json();
    if (!phoneNumber || !String(phoneNumber).trim().startsWith("+")) {
      return NextResponse.json(
        { error: "Enter mobile number with country code (e.g. +919876543210)" },
        { status: 400 }
      );
    }

    const result = await startPhoneLogin(
      auth.user.userId,
      auth.user.organizationId,
      String(phoneNumber)
    );
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.errorMessage || err?.message || "Failed to send Telegram verification code" },
      { status: 400 }
    );
  }
}

