import {
  WhatsAppProvider,
  SendMessageOptions,
  SendMessageResult,
  CreateTemplateInput,
} from "./types";
import { checkUSMarketingRestriction } from "./pricing";
import prisma from "../prisma";

export class MockProvider implements WhatsAppProvider {
  public isLive = false;

  async sendMessage(options: SendMessageOptions): Promise<SendMessageResult> {
    const metaMessageId = `wamid.mock_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    console.log(`\n================== [MOCK PROVIDER: LOCAL SIMULATION] ==================`);
    console.log(`[TIMESTAMP]   ${new Date().toISOString()}`);
    console.log(`[SIMULATION]  Simulating WhatsApp message dispatch locally (Zero Meta cost)`);
    console.log(`[RECIPIENT]   ${options.toPhoneNumber}`);
    console.log(`[TYPE]        ${options.type}`);
    if (options.templateName) console.log(`[TEMPLATE]    ${options.templateName}`);
    if (options.body) console.log(`[BODY]        "${options.body.substring(0, 80)}"`);

    // Check US marketing restriction rule
    if (options.templateName) {
      const tmpl = await prisma.template.findFirst({
        where: { name: options.templateName, organizationId: options.organizationId },
      });
      if (tmpl && tmpl.category === "MARKETING") {
        const restriction = checkUSMarketingRestriction(options.toPhoneNumber, "MARKETING");
        if (restriction.restricted) {
          console.warn(`[MOCK POLICY] ⚠️ Rejected: Marketing template to US number (+1) blocked.`);
          console.log(`=========================================================================\n`);
          return {
            success: false,
            messageId: metaMessageId,
            metaMessageId,
            status: "FAILED",
            errorCode: "131049",
            errorReason: "Meta Policy: Marketing template messages to US numbers (+1) are restricted.",
            pricingCategory: "MARKETING",
          };
        }
      }
    }

    // Simulate 95% deliverability, 5% random realistic failure
    const isSuccess = Math.random() > 0.05;
    if (!isSuccess) {
      console.warn(`[MOCK SIM]   Simulated random deliverability failure (Error 131026: Undeliverable)`);
      console.log(`=========================================================================\n`);
      return {
        success: false,
        messageId: metaMessageId,
        metaMessageId,
        status: "FAILED",
        errorCode: "131026",
        errorReason: "Message Undeliverable: User not found or device unreachable.",
        pricingCategory: "UTILITY",
      };
    }

    let pricingCategory: "MARKETING" | "UTILITY" | "AUTHENTICATION" | "SERVICE" = "SERVICE";
    if (options.type === "TEMPLATE") {
      pricingCategory = "MARKETING";
    }

    console.log(`[STATUS]      SENT -> Simulated Message ID: ${metaMessageId}`);
    console.log(`[PROGRESSION] Will auto-transition to DELIVERED in 2s, READ in 5s.`);
    console.log(`=========================================================================\n`);

    // Asynchronously simulate progression: SENT -> DELIVERED (after 2s) -> READ (after 5s)
    setTimeout(async () => {
      try {
        const msg = await prisma.message.findFirst({
          where: { metaMessageId },
        });
        if (msg && msg.status === "SENT") {
          await prisma.message.update({
            where: { id: msg.id },
            data: { status: "DELIVERED" },
          });
          await prisma.messageStatusEvent.create({
            data: {
              messageId: msg.id,
              status: "DELIVERED",
              rawPayloadJson: JSON.stringify({ simulated: true, status: "delivered" }),
            },
          });
          console.log(`[MOCK EVENT]  Message ${metaMessageId} -> status updated to DELIVERED`);
        }
      } catch (err) {}
    }, 2000);

    setTimeout(async () => {
      try {
        const msg = await prisma.message.findFirst({
          where: { metaMessageId },
        });
        if (msg && msg.status === "DELIVERED") {
          await prisma.message.update({
            where: { id: msg.id },
            data: { status: "READ" },
          });
          await prisma.messageStatusEvent.create({
            data: {
              messageId: msg.id,
              status: "READ",
              rawPayloadJson: JSON.stringify({ simulated: true, status: "read" }),
            },
          });
          console.log(`[MOCK EVENT]  Message ${metaMessageId} -> status updated to READ`);
        }
      } catch (err) {}
    }, 5000);

    return {
      success: true,
      messageId: metaMessageId,
      metaMessageId,
      status: "SENT",
      pricingCategory,
    };
  }

  async createTemplate(input: CreateTemplateInput): Promise<{ id: string; status: string }> {
    const metaTemplateId = `tmpl_mock_${Date.now()}`;
    console.log(`\n[MOCK PROVIDER: CREATE TEMPLATE] Created simulated template: ${input.name} (ID: ${metaTemplateId})`);
    return {
      id: metaTemplateId,
      status: "APPROVED",
    };
  }

  async deleteTemplate(name: string): Promise<boolean> {
    console.log(`\n[MOCK PROVIDER: DELETE TEMPLATE] Deleted simulated template: ${name}`);
    return true;
  }

  async syncTemplateStatus(name: string): Promise<{ status: string; rejectionReason?: string }> {
    console.log(`\n[MOCK PROVIDER: SYNC TEMPLATE] Synced simulated template: ${name} -> APPROVED`);
    return { status: "APPROVED" };
  }

  async testConnection(): Promise<{ success: boolean; message: string; details?: any }> {
    console.log(`\n[MOCK PROVIDER: TEST CONNECTION] Testing simulated connection -> Healthy`);
    return {
      success: true,
      message: "Mock Mode: WhatsApp Cloud API simulation is active and healthy.",
      details: {
        mode: "MOCK / SIMULATED",
        apiVersion: "v21.0",
        phoneQualityRating: "GREEN",
        messagingLimitTier: "TIER_1K",
        businessVerified: true,
      },
    };
  }
}
