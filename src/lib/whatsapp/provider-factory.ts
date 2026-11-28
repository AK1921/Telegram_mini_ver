import prisma from "../prisma";
import { decryptSecret } from "../crypto";
import { WhatsAppProvider } from "./types";
import { MockProvider } from "./mock-provider";
import { MetaCloudProvider } from "./meta-cloud-provider";

export async function getWhatsAppProvider(organizationId: string): Promise<WhatsAppProvider> {
  const config = await prisma.whatsAppConfig.findUnique({
    where: { organizationId },
  });

  if (!config) {
    console.log(`\n[WHATSAPP PROVIDER FACTORY] No config found for org. Defaulting to [MOCK MODE].`);
    return new MockProvider();
  }

  if (!config.isLiveMode) {
    console.log(`\n[WHATSAPP PROVIDER FACTORY] Active Mode: [MOCK SIMULATOR MODE] (isLiveMode: false)`);
    return new MockProvider();
  }

  // Live mode: decrypt secrets and initialize Meta Cloud API Provider
  const accessToken = decryptSecret(config.accessTokenEncrypted);
  if (!accessToken || !config.phoneNumberId) {
    console.warn("\n[WHATSAPP PROVIDER FACTORY] ⚠️ Live mode is toggled ON, but missing valid access token or phone number ID. Falling back to MockProvider.");
    return new MockProvider();
  }

  console.log(`\n[WHATSAPP PROVIDER FACTORY] 🟢 Active Mode: [LIVE META CLOUD API] (Phone ID: ${config.phoneNumberId}, WABA ID: ${config.wabaId || "N/A"})`);
  return new MetaCloudProvider(config.phoneNumberId, config.wabaId, accessToken, config.apiVersion);
}
