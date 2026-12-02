import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { verifyPhoneLoginCode } from "@/lib/telegram/mtproto-auth";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  try {
    const { authId, code } = await req.json();
    if (!authId || !code) {
      return NextResponse.json({ error: "authId and verification code are required" }, { status: 400 });
    }

    const result = await verifyPhoneLoginCode(String(authId), auth.user.userId, String(code));
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.errorMessage || err?.message || "Invalid verification code" },
      { status: 400 }
    );
  }
}

