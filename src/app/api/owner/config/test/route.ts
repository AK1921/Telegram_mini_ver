import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-server";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider-factory";

export async function POST(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const provider = await getWhatsAppProvider(user.organizationId);
    const result = await provider.testConnection();

    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      message: error.message || "Failed to test connection",
    });
  }
}

