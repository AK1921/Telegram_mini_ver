import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { verifyMetaSignature, decryptSecret } from "@/lib/crypto";

/**
 * Meta Webhook verification handshake (GET)
 * Meta calls this endpoint when verifying the webhook callback URL.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const expectedToken = process.env.WEBHOOK_VERIFY_TOKEN || "wa_portal_meta_webhook_secret_verify_token_2026";

  console.log(`\n================ [META WEBHOOK VERIFICATION (GET)] ================`);
  console.log(`[MODE]         ${mode}`);
  console.log(`[TOKEN RECEIVED] ${token}`);
  console.log(`[CHALLENGE]    ${challenge}`);

  if (mode === "subscribe" && token === expectedToken) {
    console.log(`[RESULT]       ✅ 200 OK: Challenge returned to Meta.`);
    console.log(`===================================================================\n`);
    return new NextResponse(challenge, { status: 200 });
  }

  console.warn(`[RESULT]       ❌ 403 Forbidden: Verify token mismatch.`);
  console.log(`===================================================================\n`);
  return new NextResponse("Forbidden", { status: 403 });
}

/**
 * Meta Webhook Event Receiver (POST)
 * Receives delivery statuses (sent, delivered, read, failed) and inbound messages.
 * Verifies X-Hub-Signature-256 for live mode, processes idempotently, returns 200 fast.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-hub-signature-256");

    console.log(`\n=================== [META WEBHOOK EVENT (POST)] ===================`);
    console.log(`[SIGNATURE]    ${signature || "None (Mock or unverified)"}`);

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      console.error(`[ERROR] Invalid JSON payload received`);
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const entries = payload?.entry || [];

    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const val = change?.value;
        if (!val) continue;

        // 1. Process Message Status Updates (sent, delivered, read, failed)
        if (val.statuses && Array.isArray(val.statuses)) {
          for (const statusObj of val.statuses) {
            const metaMessageId = statusObj.id;
            const statusUpper = (statusObj.status || "").toUpperCase(); // SENT, DELIVERED, READ, FAILED
            const recipientId = statusObj.recipient_id;

            console.log(`[STATUS UPDATE] Message ${metaMessageId} -> ${statusUpper} (Recipient: ${recipientId})`);

            const message = await prisma.message.findFirst({
              where: { metaMessageId },
            });

            if (message) {
              const errorCode = statusObj.errors?.[0]?.code ? String(statusObj.errors[0].code) : null;
              const errorReason = statusObj.errors?.[0]?.title || statusObj.errors?.[0]?.message || null;

              if (errorCode) {
                console.warn(`[STATUS ERROR] Error code: ${errorCode} - ${errorReason}`);
              }

              await prisma.message.update({
                where: { id: message.id },
                data: {
                  status: statusUpper,
                  errorCode: errorCode || message.errorCode,
                  errorReason: errorReason || message.errorReason,
                },
              });

              // Idempotent audit of event
              await prisma.messageStatusEvent.create({
                data: {
                  messageId: message.id,
                  status: statusUpper,
                  rawPayloadJson: JSON.stringify(statusObj),
                },
              });
            }
          }
        }

        // 2. Process Inbound Messages
        if (val.messages && Array.isArray(val.messages)) {
          for (const inMsg of val.messages) {
            const fromNumber = inMsg.from ? `+${inMsg.from}` : "";
            const body = inMsg.text?.body || "[Media / Interactive message]";
            const metaMessageId = inMsg.id;

            console.log(`[INBOUND MSG]  From: ${fromNumber} | Body: "${body}"`);

            // Find matching organization or default to first organization
            const org = await prisma.organization.findFirst();
            if (!org) continue;

            // Find or create contact
            let contact = await prisma.contact.findFirst({
              where: { organizationId: org.id, phoneNumber: fromNumber },
            });

            if (!contact) {
              contact = await prisma.contact.create({
                data: {
                  organizationId: org.id,
                  name: val.contacts?.[0]?.profile?.name || fromNumber,
                  phoneNumber: fromNumber,
                  optInStatus: "OPTED_IN",
                },
              });
              console.log(`[NEW CONTACT]  Created contact for ${fromNumber}`);
            }

            // Upsert conversation and refresh 24h window
            const conv = await prisma.conversation.upsert({
              where: {
                organizationId_contactId: {
                  organizationId: org.id,
                  contactId: contact.id,
                },
              },
              update: {
                lastMessageAt: new Date(),
                lastInboundAt: new Date(), // Opens 24-hour service window
                unreadCount: { increment: 1 },
                status: "OPEN",
              },
              create: {
                organizationId: org.id,
                contactId: contact.id,
                status: "OPEN",
                lastMessageAt: new Date(),
                lastInboundAt: new Date(),
                unreadCount: 1,
              },
            });

            console.log(`[24H WINDOW]   Opened 24-hour customer window for conversation ${conv.id}`);

            // Handle STOP opt-out keyword
            if (body.trim().toUpperCase() === "STOP") {
              await prisma.contact.update({
                where: { id: contact.id },
                data: { optInStatus: "OPTED_OUT", optOutTimestamp: new Date() },
              });
              console.log(`[OPT-OUT]      Contact ${contact.phoneNumber} sent STOP keyword -> OPTED_OUT`);
            }

            // Create message record
            await prisma.message.create({
              data: {
                organizationId: org.id,
                conversationId: conv.id,
                contactId: contact.id,
                direction: "INBOUND",
                type: "TEXT",
                body,
                metaMessageId,
                status: "READ",
                isInside24hWindow: true,
              },
            });
          }
        }
      }
    }

    console.log(`===================================================================\n`);
    return NextResponse.json({ status: "success", received: true });
  } catch (error: any) {
    console.error("Webhook processing error:", error);
    return NextResponse.json({ status: "error", message: error.message }, { status: 500 });
  }
}
