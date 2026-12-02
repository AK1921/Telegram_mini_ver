import { NextRequest, NextResponse } from "next/server";
import { startPublicPhoneLogin } from "@/lib/telegram/mtproto-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const raw = String(body.phoneNumber || body.identifier || "").trim();
    if (!raw || raw.replace(/\D/g, "").length < 7) {
      return NextResponse.json(
        { error: "Enter a valid mobile number with country code (e.g. +919876543210)" },
        { status: 400 }
      );
    }

    const res = await startPublicPhoneLogin(raw);

    return NextResponse.json({
      success: true,
      authId: res.authId,
      chatId: res.phoneNumber,
      message: "Verification code sent to your Telegram app.",
    });
  } catch (err: any) {
    console.error("[TELEGRAM OTP SEND ERROR]", err);
    return NextResponse.json(
      { error: err?.errorMessage || err?.message || "Failed to send Telegram code" },
      { status: 400 }
    );
  }
}
