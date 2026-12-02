import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { getQrLoginStatus } from "@/lib/telegram/mtproto-auth";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;

  const authId = new URL(req.url).searchParams.get("authId");
  if (!authId) {
    return NextResponse.json({ error: "authId is required" }, { status: 400 });
  }

  const result = getQrLoginStatus(authId, auth.user.userId);
  return NextResponse.json(result);
}

