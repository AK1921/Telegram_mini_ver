export interface SendMessageOptions {
  organizationId: string;
  toPhoneNumber: string;
  type: "TEMPLATE" | "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT" | "INTERACTIVE" | "OTP";
  body?: string;
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: any[];
  mediaUrl?: string;
  buttons?: Array<{ id: string; title: string }>;
  contactId?: string;
}

export interface SendMessageResult {
  success: boolean;
  messageId: string;
  metaMessageId?: string;
  status: "SENT" | "DELIVERED" | "FAILED";
  errorCode?: string;
  errorReason?: string;
  pricingCategory?: "MARKETING" | "UTILITY" | "AUTHENTICATION" | "SERVICE";
}

export interface CreateTemplateInput {
  name: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  language: string;
  components: any[];
}

export interface WebhookEventPayload {
  object: string;
  entry: Array<{
    id: string;
    changes: Array<{
      value: {
        messaging_product: string;
        metadata: {
          display_phone_number: string;
          phone_number_id: string;
        };
        contacts?: Array<{
          profile: { name: string };
          wa_id: string;
        }>;
        messages?: Array<{
          from: string;
          id: string;
          timestamp: string;
          text?: { body: string };
          type: string;
          image?: { id: string; mime_type: string; sha256: string };
          interactive?: { type: string; button_reply?: { id: string; title: string } };
        }>;
        statuses?: Array<{
          id: string;
          status: "sent" | "delivered" | "read" | "failed";
          timestamp: string;
          recipient_id: string;
          pricing?: {
            billable: boolean;
            pricing_model: string;
            category: "marketing" | "utility" | "authentication" | "service";
          };
          errors?: Array<{
            code: number;
            title: string;
            message?: string;
            error_data?: { details: string };
          }>;
        }>;
      };
      field: string;
    }>;
  }>;
}

export interface WhatsAppProvider {
  isLive: boolean;
  sendMessage(options: SendMessageOptions): Promise<SendMessageResult>;
  createTemplate(input: CreateTemplateInput): Promise<{ id: string; status: string }>;
  deleteTemplate(name: string): Promise<boolean>;
  syncTemplateStatus(name: string): Promise<{ status: string; rejectionReason?: string }>;
  testConnection(): Promise<{ success: boolean; message: string; details?: any }>;
}

