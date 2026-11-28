import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { ensureTelegramAutoPoller, pollOrganizationUpdates } from "@/lib/telegram/auto-poller";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    ensureTelegramAutoPoller();
    const processed = await pollOrganizationUpdates(user.organizationId);
    return NextResponse.json({ success: true, processed });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
