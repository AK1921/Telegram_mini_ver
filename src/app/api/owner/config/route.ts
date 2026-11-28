import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { encryptSecret, maskSecret, decryptSecret } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  // STRICT BACKEND GUARD: Only OWNER can access this route!
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const config = await prisma.whatsAppConfig.findUnique({
    where: { organizationId: user.organizationId },
  });

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://yourdomain.com";
  const webhookUrl = `${baseUrl}/api/whatsapp/webhook`;

  if (!config) {
    return NextResponse.json({
      config: {
        metaAppId: "",
        appSecretMasked: "",
        wabaId: "",
        phoneNumberId: "",
        accessTokenMasked: "",
        webhookVerifyTokenMasked: "",
        apiVersion: "v21.0",
        displayPhoneNumber: "",
        isLiveMode: false,
        webhookUrl,
      },
    });
  }

  const rawSecret = decryptSecret(config.appSecretEncrypted);
  const rawToken = decryptSecret(config.accessTokenEncrypted);
  const rawVerify = decryptSecret(config.webhookVerifyTokenEncrypted);

  return NextResponse.json({
    config: {
      metaAppId: config.metaAppId,
      appSecretMasked: maskSecret(rawSecret),
      wabaId: config.wabaId,
      phoneNumberId: config.phoneNumberId,
      accessTokenMasked: maskSecret(rawToken),
      webhookVerifyTokenMasked: rawVerify ? maskSecret(rawVerify) : "wa_portal_meta_webhook_secret_verify_token_2026",
      apiVersion: config.apiVersion,
      displayPhoneNumber: config.displayPhoneNumber,
      isLiveMode: config.isLiveMode,
      webhookUrl,
      verifyTokenDisplay: rawVerify || "wa_portal_meta_webhook_secret_verify_token_2026",
    },
  });
}

export async function POST(req: NextRequest) {
  // STRICT BACKEND GUARD
  const auth = await requireOwner(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const {
      metaAppId,
      appSecret,
      wabaId,
      phoneNumberId,
      accessToken,
      webhookVerifyToken,
      apiVersion = "v21.0",
      displayPhoneNumber,
      isLiveMode,
    } = body;

    const existing = await prisma.whatsAppConfig.findUnique({
      where: { organizationId: user.organizationId },
    });

    const updateData: any = {
      metaAppId: metaAppId !== undefined ? metaAppId : existing?.metaAppId,
      wabaId: wabaId !== undefined ? wabaId : existing?.wabaId,
      phoneNumberId: phoneNumberId !== undefined ? phoneNumberId : existing?.phoneNumberId,
      apiVersion: apiVersion || "v21.0",
      displayPhoneNumber: displayPhoneNumber || existing?.displayPhoneNumber || "+1 (555) 123-4567",
      isLiveMode: isLiveMode !== undefined ? Boolean(isLiveMode) : existing?.isLiveMode || false,
      updatedBy: user.email,
    };

    // Only update and encrypt secrets if a new non-masked value was provided
    if (appSecret && !appSecret.startsWith("••••")) {
      updateData.appSecretEncrypted = encryptSecret(appSecret);
    }
    if (accessToken && !accessToken.startsWith("••••")) {
      updateData.accessTokenEncrypted = encryptSecret(accessToken);
    }
    if (webhookVerifyToken && !webhookVerifyToken.startsWith("••••")) {
      updateData.webhookVerifyTokenEncrypted = encryptSecret(webhookVerifyToken);
    }

    const config = await prisma.whatsAppConfig.upsert({
      where: { organizationId: user.organizationId },
      update: updateData,
      create: {
        organizationId: user.organizationId,
        metaAppId: metaAppId || "",
        appSecretEncrypted: appSecret ? encryptSecret(appSecret) : "",
        wabaId: wabaId || "",
        phoneNumberId: phoneNumberId || "",
        accessTokenEncrypted: accessToken ? encryptSecret(accessToken) : "",
        webhookVerifyTokenEncrypted: webhookVerifyToken ? encryptSecret(webhookVerifyToken) : "",
        apiVersion,
        displayPhoneNumber: displayPhoneNumber || "+1 (555) 123-4567",
        isLiveMode: Boolean(isLiveMode),
        updatedBy: user.email,
      },
    });

    console.log(`\n================== [WHATSAPP CONFIG SAVED] ==================`);
    console.log(`[USER]         ${user.email} (${user.role})`);
    console.log(`[LIVE MODE]    ${config.isLiveMode ? "🟢 LIVE META GRAPH API" : "🟡 MOCK SIMULATOR MODE"}`);
    console.log(`[PHONE ID]     ${config.phoneNumberId}`);
    console.log(`[WABA ID]      ${config.wabaId}`);
    console.log(`[API VERSION]  ${config.apiVersion}`);
    console.log(`=============================================================\n`);

    // Record audit log
    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "UPDATE_WHATSAPP_CONFIG",
        entityType: "WHATSAPP_CONFIG",
        entityId: config.id,
        detailsJson: JSON.stringify({
          isLiveMode: config.isLiveMode,
          apiVersion: config.apiVersion,
          displayPhoneNumber: config.displayPhoneNumber,
          secretsUpdated: {
            appSecret: !!(appSecret && !appSecret.startsWith("••••")),
            accessToken: !!(accessToken && !accessToken.startsWith("••••")),
          },
        }),
      },
    });

    return NextResponse.json({
      success: true,
      message: "WhatsApp Configuration updated and encrypted securely.",
      isLiveMode: config.isLiveMode,
    });
  } catch (error: any) {
    console.error("WhatsApp config update error:", error);
    return NextResponse.json({ error: error.message || "Failed to update configuration" }, { status: 500 });
  }
}
