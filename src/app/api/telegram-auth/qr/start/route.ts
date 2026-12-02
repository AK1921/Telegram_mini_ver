import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { startQrLogin } from "@/lib/telegram/mtproto-auth";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  try {
    const result = await startQrLogin(auth.user.userId, auth.user.organizationId);
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.errorMessage || err?.message || "Failed to generate Telegram QR code" },
      { status: 400 }
    );
  }
}

