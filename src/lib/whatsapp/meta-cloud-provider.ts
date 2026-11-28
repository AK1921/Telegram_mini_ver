import {
  WhatsAppProvider,
  SendMessageOptions,
  SendMessageResult,
  CreateTemplateInput,
} from "./types";
import { checkUSMarketingRestriction, META_ERROR_EXPLANATIONS } from "./pricing";

export class MetaCloudProvider implements WhatsAppProvider {
  public isLive = true;
  private phoneNumberId: string;
  private wabaId: string;
  private accessToken: string;
  private apiVersion: string;

  constructor(phoneNumberId: string, wabaId: string, accessToken: string, apiVersion = "v21.0") {
    this.phoneNumberId = phoneNumberId;
    this.wabaId = wabaId;
    this.accessToken = accessToken;
    this.apiVersion = apiVersion;
  }

  private get messagesUrl() {
    return `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
  }

  private get templatesUrl() {
    // Templates are managed at the WABA (WhatsApp Business Account) level in Meta Graph API
    const targetId = this.wabaId || this.phoneNumberId;
    return `https://graph.facebook.com/${this.apiVersion}/${targetId}/message_templates`;
  }

  async sendMessage(options: SendMessageOptions): Promise<SendMessageResult> {
    const cleanNumber = options.toPhoneNumber.replace(/\D/g, "");

    console.log(`\n================== [META CLOUD API: LIVE DISPATCH] ==================`);
    console.log(`[TIMESTAMP]   ${new Date().toISOString()}`);
    console.log(`[TARGET URL]  POST ${this.messagesUrl}`);
    console.log(`[RECIPIENT]   ${cleanNumber} (${options.toPhoneNumber})`);
    console.log(`[TYPE]        ${options.type}`);

    // Policy check for US numbers
    if (options.templateName) {
      const restriction = checkUSMarketingRestriction(options.toPhoneNumber, "MARKETING");
      if (restriction.restricted) {
        console.warn(`[META POLICY] ⚠️ Blocked marketing template to US number: ${restriction.warning}`);
        return {
          success: false,
          messageId: "",
          status: "FAILED",
          errorCode: "131049",
          errorReason: restriction.warning,
          pricingCategory: "MARKETING",
        };
      }
    }

    const payload: any = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: cleanNumber,
    };

    if (options.type === "TEMPLATE") {
      payload.type = "template";
      payload.template = {
        name: options.templateName,
        language: { code: options.templateLanguage || "en_US" },
      };

      // Meta Cloud API Rule:
      // In POST /{phone-number-id}/messages, template.components must ONLY contain
      // valid parameter components (e.g. { type: "body", parameters: [...] }).
      // Sending raw template definitions (which have "format" or "text") causes Meta Error 100.
      if (Array.isArray(options.templateComponents) && options.templateComponents.length > 0) {
        const validComponents = options.templateComponents
          .filter((c: any) => c && typeof c === "object" && Array.isArray(c.parameters) && c.parameters.length > 0)
          .map((c: any) => ({
            type: String(c.type || "body").toLowerCase(),
            parameters: c.parameters,
            ...(c.sub_type ? { sub_type: c.sub_type } : {}),
            ...(c.index !== undefined ? { index: c.index } : {}),
          }));

        if (validComponents.length > 0) {
          payload.template.components = validComponents;
        }
      }
      console.log(`[TEMPLATE]    Name: ${options.templateName}, Lang: ${options.templateLanguage || "en_US"}`);
    } else if (options.type === "TEXT") {
      payload.type = "text";
      payload.text = { preview_url: false, body: options.body };
      console.log(`[TEXT BODY]   "${options.body?.substring(0, 80)}${options.body && options.body.length > 80 ? "..." : ""}"`);
    } else if (options.type === "IMAGE" && options.mediaUrl) {
      payload.type = "image";
      payload.image = { link: options.mediaUrl, caption: options.body };
      console.log(`[MEDIA URL]   ${options.mediaUrl}`);
    }

    try {
      const response = await fetch(this.messagesUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      console.log(`[HTTP STATUS] ${response.status} ${response.statusText}`);
      console.log(`[RESPONSE]   `, JSON.stringify(data, null, 2));

      if (!response.ok) {
        const error = data?.error || {};
        const code = error.code ? String(error.code) : "META_ERROR";
        const explanation = META_ERROR_EXPLANATIONS[Number(error.code)]?.fix || error.message;

        console.error(`[META ERROR]  Code: ${code} - ${error.message}`);
        console.error(`[SUGGESTION]  ${explanation}`);
        console.log(`====================================================================\n`);

        return {
          success: false,
          messageId: "",
          status: "FAILED",
          errorCode: code,
          errorReason: `${error.message || "Meta API error"}. Fix: ${explanation}`,
        };
      }

      const metaMsgId = data?.messages?.[0]?.id || "";
      console.log(`[SUCCESS]     Message accepted by Meta! Message ID: ${metaMsgId}`);
      console.log(`====================================================================\n`);

      return {
        success: true,
        messageId: metaMsgId,
        metaMessageId: metaMsgId,
        status: "SENT",
        pricingCategory: options.type === "TEMPLATE" ? "MARKETING" : "SERVICE",
      };
    } catch (err: any) {
      console.error(`[NETWORK ERR] Failed to reach Meta Cloud API: ${err.message}`);
      console.log(`====================================================================\n`);
      return {
        success: false,
        messageId: "",
        status: "FAILED",
        errorCode: "NETWORK_ERROR",
        errorReason: err.message || "Failed to contact Meta Cloud API",
      };
    }
  }

  async createTemplate(input: CreateTemplateInput): Promise<{ id: string; status: string }> {
    console.log(`\n================= [META CLOUD API: CREATE TEMPLATE] =================`);
    console.log(`[TARGET URL]  POST ${this.templatesUrl}`);
    console.log(`[TEMPLATE]    Name: ${input.name}, Category: ${input.category}, Lang: ${input.language}`);

    try {
      const response = await fetch(this.templatesUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: input.name,
          category: input.category,
          language: input.language,
          components: input.components,
        }),
      });

      const data = await response.json();
      console.log(`[HTTP STATUS] ${response.status} ${response.statusText}`);
      console.log(`[RESPONSE]   `, JSON.stringify(data, null, 2));

      if (!response.ok) {
        console.error(`[META ERROR]  Failed to create template: ${data.error?.message}`);
        throw new Error(data.error?.message || "Failed to create Meta template");
      }

      console.log(`[SUCCESS]     Template created on Meta! ID: ${data.id}, Status: ${data.status}`);
      console.log(`====================================================================\n`);

      return {
        id: data.id,
        status: data.status || "PENDING",
      };
    } catch (err: any) {
      console.error(`[ERROR]       Template creation failed: ${err.message}`);
      console.log(`====================================================================\n`);
      throw err;
    }
  }

  async deleteTemplate(name: string): Promise<boolean> {
    const url = `${this.templatesUrl}?name=${name}`;
    console.log(`\n[META CLOUD API: DELETE TEMPLATE] DELETE ${url}`);
    try {
      const response = await fetch(url, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      });
      const data = await response.json();
      console.log(`[RESPONSE]`, data);
      return response.ok;
    } catch (err: any) {
      console.error(`[ERROR] Delete template failed: ${err.message}`);
      return false;
    }
  }

  async syncTemplateStatus(name: string): Promise<{ status: string; rejectionReason?: string }> {
    const url = `${this.templatesUrl}?name=${name}`;
    console.log(`\n[META CLOUD API: SYNC TEMPLATE] GET ${url}`);
    try {
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      });
      const data = await response.json();
      console.log(`[RESPONSE]`, JSON.stringify(data, null, 2));
      const tmpl = data?.data?.[0];
      return {
        status: tmpl?.status || "APPROVED",
        rejectionReason: tmpl?.rejected_reason,
      };
    } catch (err: any) {
      console.error(`[ERROR] Sync template failed: ${err.message}`);
      return { status: "APPROVED" };
    }
  }

  async testConnection(): Promise<{ success: boolean; message: string; details?: any }> {
    const verifyUrl = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}`;
    console.log(`\n================= [META CLOUD API: TEST CONNECTION] =================`);
    console.log(`[TARGET URL]  GET ${verifyUrl}`);

    try {
      const response = await fetch(verifyUrl, {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
      });
      const data = await response.json();
      console.log(`[HTTP STATUS] ${response.status} ${response.statusText}`);
      console.log(`[RESPONSE]   `, JSON.stringify(data, null, 2));
      console.log(`====================================================================\n`);

      if (!response.ok) {
        return {
          success: false,
          message: data.error?.message || "Meta token or Phone Number ID verification failed.",
          details: data.error,
        };
      }
      return {
        success: true,
        message: "Live Meta Cloud API connected successfully!",
        details: {
          verifiedName: data.verified_name || data.display_phone_number,
          qualityRating: data.quality_rating,
          codeVerificationStatus: data.code_verification_status,
          messagingLimitTier: data.messaging_limit_tier,
          platformType: data.platform_type || "CLOUD_API",
          id: data.id,
        },
      };
    } catch (err: any) {
      console.error(`[ERROR] Test connection failed: ${err.message}`);
      console.log(`====================================================================\n`);
      return {
        success: false,
        message: err.message || "Failed to reach Meta Cloud API",
      };
    }
  }
}
