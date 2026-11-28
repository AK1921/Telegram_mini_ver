/**
 * WhatsApp Business Platform Meta Cloud Pricing & Policy Constants
 */

export const META_PRICING = {
  // Estimated USD per message based on Meta conversation-based / per-message pricing
  MARKETING: 0.025,
  UTILITY: 0.015,
  AUTHENTICATION: 0.03,
  SERVICE: 0.008, // Inside 24h customer service window (User-initiated free tier / low cost)
};

/**
 * Check if a phone number is a US/Canada (+1) number
 */
export function isUSPhoneNumber(phoneNumber: string): boolean {
  const clean = phoneNumber.replace(/\D/g, "");
  return clean.startsWith("1") && clean.length === 11;
}

/**
 * Meta policy warning: Marketing template messages to US numbers (+1)
 * are heavily restricted or blocked by Meta's ecosystem engagement policies.
 */
export function checkUSMarketingRestriction(
  phoneNumber: string,
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION" | string
): { restricted: boolean; warning?: string } {
  if (isUSPhoneNumber(phoneNumber) && category.toUpperCase() === "MARKETING") {
    return {
      restricted: true,
      warning:
        "CRITICAL POLICY NOTICE: Meta heavily restricts or blocks marketing template messages to US/Canada (+1) phone numbers (Error 131049 / Ecosystem Engagement). Utility and Authentication templates are allowed.",
    };
  }
  return { restricted: false };
}

/**
 * Validates 24-hour customer service window for free-form messaging
 */
export function isCustomerWindowActive(lastInboundAt: Date | null | undefined): boolean {
  if (!lastInboundAt) return false;
  const now = new Date().getTime();
  const lastInboundTime = new Date(lastInboundAt).getTime();
  const diffHours = (now - lastInboundTime) / (1000 * 60 * 60);
  return diffHours <= 24;
}

/**
 * Human-friendly explanations for common Meta WhatsApp API error codes
 */
export const META_ERROR_EXPLANATIONS: Record<number, { title: string; fix: string }> = {
  131049: {
    title: "Ecosystem Engagement / Marketing Limits Restriction",
    fix: "Meta restricted this marketing send to protect user experience, or the recipient is in the US/Canada (+1) where marketing messages are restricted, or user reached per-day marketing limit.",
  },
  131026: {
    title: "Message Undeliverable",
    fix: "The recipient phone number is not registered on WhatsApp or has blocked your business number.",
  },
  131047: {
    title: "24-Hour Customer Service Window Closed",
    fix: "More than 24 hours have passed since the customer's last message. You must use an approved WhatsApp Template to initiate conversation.",
  },
  132000: {
    title: "Template Does Not Exist",
    fix: "The template name or language code does not match any approved template in your WABA.",
  },
  132001: {
    title: "Template Paused or Rejected",
    fix: "The template has been paused by Meta due to low user quality feedback, or rejected during review.",
  },
  130429: {
    title: "Rate Limit Exceeded",
    fix: "You exceeded the messaging limit tier for your phone number. Upgrade your messaging tier or distribute sends through queue.",
  },
  131042: {
    title: "Payment / Billing Issue",
    fix: "There is an issue with your Meta Business Manager payment method or credit line.",
  },
  133004: {
    title: "Phone Number Registration Incomplete",
    fix: "The phone number has not finished 2-step verification PIN registration on Meta.",
  },
};

