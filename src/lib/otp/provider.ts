export interface SmsOtpResult {
  success: boolean;
  provider: string;
  isMock: boolean;
  error?: string;
}

/**
 * Pluggable SMS OTP Provider Adapter (zero-cost mock in dev, or Twilio / generic Webhook).
 * Never pretends production SMS delivery succeeded if credentials are missing.
 */
export async function sendSmsOtp(phoneNumber: string, code: string): Promise<SmsOtpResult> {
  const provider = String(process.env.OTP_PROVIDER || "mock").toLowerCase().trim();
  const apiKey = String(process.env.OTP_API_KEY || "").trim();
  const apiSecret = String(process.env.OTP_API_SECRET || "").trim();
  const senderId = String(process.env.OTP_SENDER_ID || "").trim();
  const endpoint = String(process.env.OTP_API_ENDPOINT || "").trim();

  if (provider === "mock") {
    console.log(`[MOCK SMS OTP] -> ${phoneNumber}: Your verification code is ${code}`);
    return { success: true, provider: "mock", isMock: true };
  }

  if (provider === "twilio") {
    if (!apiKey || !apiSecret || !senderId) {
      return {
        success: false,
        provider: "twilio",
        isMock: false,
        error: "Twilio OTP_API_KEY, OTP_API_SECRET, and OTP_SENDER_ID are not configured in .env",
      };
    }
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");
    const params = new URLSearchParams({
      To: phoneNumber,
      From: senderId,
      Body: `Your Telegram Portal verification code is: ${code}`,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${apiKey}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    if (!res.ok) {
      const errText = await res.text();
      return { success: false, provider: "twilio", isMock: false, error: errText };
    }
    return { success: true, provider: "twilio", isMock: false };
  }

  if (provider === "webhook" || provider === "msg91" || provider === "custom") {
    if (!endpoint || !apiKey) {
      return {
        success: false,
        provider,
        isMock: false,
        error: "OTP_API_ENDPOINT and OTP_API_KEY must be configured in .env",
      };
    }
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phoneNumber,
        code,
        senderId,
        message: `Your Telegram Portal verification code is: ${code}`,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      return { success: false, provider, isMock: false, error: errText };
    }
    return { success: true, provider, isMock: false };
  }

  return {
    success: false,
    provider,
    isMock: false,
    error: `Unsupported OTP_PROVIDER "${provider}". Use mock, twilio, or webhook.`,
  };
}

