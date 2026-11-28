import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";

export async function POST(req: NextRequest) {
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const { pin } = await req.json();

    if (!pin || pin.length !== 6 || !/^\d{6}$/.test(pin)) {
      return NextResponse.json(
        { error: "Invalid registration PIN. Meta requires a 6-digit numeric two-step verification PIN." },
        { status: 400 }
      );
    }

    const config = await prisma.whatsAppConfig.findUnique({
      where: { organizationId: user.organizationId },
    });

    if (!config) {
      return NextResponse.json({ error: "WhatsApp config not found" }, { status: 404 });
    }

    console.log(`\n================== [META CLOUD API: REGISTER PHONE NUMBER] ==================`);
    console.log(`[PHONE NUMBER ID] ${config.phoneNumberId}`);
    console.log(`[API VERSION]     ${config.apiVersion}`);
    console.log(`[LIVE MODE]       ${config.isLiveMode}`);

    if (!config.isLiveMode) {
      console.log(`[MOCK MODE]       Simulated phone number registration with 6-digit PIN.`);
      console.log(`============================================================================\n`);
      return NextResponse.json({
        success: true,
        message: "Mock Mode: Phone number registered successfully with 6-digit PIN.",
      });
    }

    const accessToken = decryptSecret(config.accessTokenEncrypted);
    if (!accessToken || !config.phoneNumberId) {
      return NextResponse.json(
        { error: "Missing Access Token or Phone Number ID in configuration" },
        { status: 400 }
      );
    }

    const registerUrl = `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/register`;
    console.log(`[TARGET URL]      POST ${registerUrl}`);

    const response = await fetch(registerUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        pin,
      }),
    });

    const data = await response.json();
    console.log(`[HTTP STATUS]     ${response.status} ${response.statusText}`);
    console.log(`[RESPONSE]       `, JSON.stringify(data, null, 2));
    console.log(`============================================================================\n`);

    if (!response.ok) {
      const err = data.error || {};
      let userFriendlyMessage = err.message || "Failed to register phone number on Meta";
      if (err.code === 133010) {
        userFriendlyMessage = "Phone number is already registered and verified on Meta Cloud API.";
      }
      return NextResponse.json(
        {
          success: err.code === 133010, // If already registered, treat as success/ready!
          message: userFriendlyMessage,
          error: userFriendlyMessage,
          details: data.error,
        },
        { status: err.code === 133010 ? 200 : 400 }
      );
    }

    // Record audit log
    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "REGISTER_PHONE_NUMBER_WITH_META",
        entityType: "WHATSAPP_CONFIG",
        entityId: config.id,
        detailsJson: JSON.stringify({ phoneNumberId: config.phoneNumberId }),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Phone number registered successfully with Meta Cloud API!",
      data,
    });
  } catch (err: any) {
    console.error("[REGISTER ERROR]", err);
    return NextResponse.json({ error: err.message || "Failed to register number" }, { status: 500 });
  }
}

