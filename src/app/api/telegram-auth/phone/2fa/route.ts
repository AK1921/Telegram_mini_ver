import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { verifyPhone2FA } from "@/lib/telegram/mtproto-auth";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  try {
    const { authId, password } = await req.json();
    if (!authId || !password) {
      return NextResponse.json({ error: "authId and 2FA password are required" }, { status: 400 });
    }

    const result = await verifyPhone2FA(String(authId), auth.user.userId, String(password));
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.errorMessage || err?.message || "Invalid two-step verification password" },
      { status: 400 }
    );
  }
}

