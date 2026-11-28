import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider-factory";
import { isCustomerWindowActive, checkUSMarketingRestriction, META_PRICING } from "@/lib/whatsapp/pricing";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const {
      contactId,
      toPhoneNumber,
      type = "TEXT", // TEMPLATE or TEXT
      text,
      templateName,
      templateLanguage = "en_US",
      templateVariables = {},
    } = body;

    let contact: any = null;
    if (contactId) {
      contact = await prisma.contact.findUnique({ where: { id: contactId } });
    } else if (toPhoneNumber) {
      let clean = toPhoneNumber.replace(/[^\d+]/g, "");
      if (!clean.startsWith("+")) clean = `+${clean}`;
      contact = await prisma.contact.findFirst({
        where: { organizationId: user.organizationId, phoneNumber: clean },
      });
      if (!contact) {
        // Auto-create contact
        contact = await prisma.contact.create({
          data: {
            organizationId: user.organizationId,
            name: clean,
            phoneNumber: clean,
            optInStatus: "OPTED_IN",
          },
        });
      }
    }

    if (!contact) {
      return NextResponse.json({ error: "Contact not found or invalid phone number" }, { status: 400 });
    }

    // 1. Check Opt-in status
    if (contact.optInStatus === "OPTED_OUT") {
      return NextResponse.json(
        {
          error:
            "Recipient has opted out (STOP keywords or revoked opt-in). Policy prevents sending business messages to opted-out contacts.",
        },
        { status: 400 }
      );
    }

    // Find conversation to check 24-hour customer window
    const conversation = await prisma.conversation.findUnique({
      where: {
        organizationId_contactId: {
          organizationId: user.organizationId,
          contactId: contact.id,
        },
      },
    });

    const isInsideWindow = isCustomerWindowActive(conversation?.lastInboundAt);

    // 2. Check 24-hour service window for free-form messages
    if (type !== "TEMPLATE" && !isInsideWindow) {
      return NextResponse.json(
        {
          error:
            "24-Hour Customer Window Expired: Outside the 24-hour customer window, you cannot send free-form messages. You must initiate with an approved WhatsApp Template (Meta error 131047).",
        },
        { status: 400 }
      );
    }

    // 3. Template & US Marketing restriction check
    let templateComponents: any[] = [];
    let messageBody = text || "";
    let pricingCategory = isInsideWindow ? "SERVICE" : "UTILITY";

    if (type === "TEMPLATE") {
      const tmpl = await prisma.template.findFirst({
        where: { name: templateName, organizationId: user.organizationId },
      });

      if (!tmpl) {
        return NextResponse.json({ error: `Template '${templateName}' not found` }, { status: 404 });
      }

      pricingCategory = tmpl.category;

      // US Marketing policy check
      if (tmpl.category === "MARKETING") {
        const usCheck = checkUSMarketingRestriction(contact.phoneNumber, "MARKETING");
        if (usCheck.restricted) {
          return NextResponse.json(
            {
              error: usCheck.warning,
              isRestricted: true,
            },
            { status: 400 }
          );
        }
      }

      messageBody = `[Template: ${tmpl.name}]`;
      if (tmpl.componentsJson) {
        try {
          const comps = JSON.parse(tmpl.componentsJson);
          const bodyComp = comps.find((c: any) => c.type === "BODY");
          if (bodyComp?.text) {
            let rendered = bodyComp.text;
            Object.entries(templateVariables).forEach(([key, val]) => {
              rendered = rendered.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), String(val));
            });
            messageBody = rendered;
          }
        } catch {}
      }

      // Build Meta-compliant component parameters for POST /{phone_id}/messages
      const varKeys = Object.keys(templateVariables || {});
      if (varKeys.length > 0) {
        const sortedKeys = [...varKeys].sort((a, b) => {
          const numA = parseInt(a, 10);
          const numB = parseInt(b, 10);
          if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
          return a.localeCompare(b);
        });

        templateComponents = [
          {
            type: "body",
            parameters: sortedKeys.map((k) => ({
              type: "text",
              text: String(templateVariables[k]),
            })),
          },
        ];
      }
    }

    // 4. Send via Provider
    const provider = await getWhatsAppProvider(user.organizationId);
    const sendResult = await provider.sendMessage({
      organizationId: user.organizationId,
      toPhoneNumber: contact.phoneNumber,
      type: type as any,
      body: messageBody,
      templateName,
      templateLanguage,
      templateComponents,
      contactId: contact.id,
    });

    // 5. Ensure conversation exists
    const conv = await prisma.conversation.upsert({
      where: {
        organizationId_contactId: {
          organizationId: user.organizationId,
          contactId: contact.id,
        },
      },
      update: {
        lastMessageAt: new Date(),
        status: "OPEN",
      },
      create: {
        organizationId: user.organizationId,
        contactId: contact.id,
        status: "OPEN",
        lastMessageAt: new Date(),
      },
    });

    // 6. Record message in DB
    const message = await prisma.message.create({
      data: {
        organizationId: user.organizationId,
        conversationId: conv.id,
        contactId: contact.id,
        direction: "OUTBOUND",
        type,
        body: messageBody,
        metaMessageId: sendResult.metaMessageId || `wamid_${Date.now()}`,
        status: sendResult.status,
        errorCode: sendResult.errorCode,
        errorReason: sendResult.errorReason,
        pricingCategory: sendResult.pricingCategory || pricingCategory,
        isInside24hWindow: isInsideWindow,
      },
    });

    // Record initial status event
    await prisma.messageStatusEvent.create({
      data: {
        messageId: message.id,
        status: sendResult.status,
        rawPayloadJson: JSON.stringify(sendResult),
      },
    });

    // Debit wallet balance only if message was successfully accepted
    if (sendResult.success) {
      const cost = META_PRICING[pricingCategory as keyof typeof META_PRICING] || 0.015;
      await prisma.organization.update({
        where: { id: user.organizationId },
        data: { walletBalance: { decrement: cost } },
      });
    }

    if (!sendResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: sendResult.errorReason || "Failed to dispatch message via WhatsApp API",
          message,
          sendResult,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message,
      sendResult,
    });
  } catch (error: any) {
    console.error("Message send error:", error);
    return NextResponse.json({ error: error.message || "Failed to send message" }, { status: 500 });
  }
}

