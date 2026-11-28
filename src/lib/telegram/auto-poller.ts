import prisma from "../prisma";
import { getTelegramProvider } from "./provider-factory";
import { processTelegramUpdate } from "./bot-engine";

const globalForPoller = globalThis as unknown as {
  tgAutoPollerStarted?: boolean;
  tgPollInFlight?: boolean;
};

/**
 * Polls Telegram once for a given organization (concurrency-safe).
 */
export async function pollOrganizationUpdates(organizationId: string): Promise<number> {
  if (globalForPoller.tgPollInFlight) return 0;
  globalForPoller.tgPollInFlight = true;

  try {
    const config = await prisma.telegramConfig.findUnique({
      where: { organizationId },
    });
    if (!config || !config.isLiveMode || !config.usePolling) return 0;

    const provider = await getTelegramProvider(organizationId);
    if (!provider.isLive) return 0;

    const offset = config.lastUpdateId > 0 ? config.lastUpdateId + 1 : 0;
    const res = await provider.getUpdates(offset, 50);
    if (!res.success || res.updates.length === 0) return 0;

    let maxUpdateId = config.lastUpdateId;
    for (const update of res.updates) {
      await processTelegramUpdate(organizationId, update);
      if (update.update_id > maxUpdateId) {
        maxUpdateId = update.update_id;
      }
    }

    if (maxUpdateId > config.lastUpdateId) {
      await prisma.telegramConfig.update({
        where: { id: config.id },
        data: { lastUpdateId: maxUpdateId },
      });
    }

    return res.updates.length;
  } catch (err) {
    console.error("[TELEGRAM AUTO-POLLER] Error:", err);
    return 0;
  } finally {
    globalForPoller.tgPollInFlight = false;
  }
}

/**
 * Starts a background polling loop (every 2.5s) in Node.js dev/server runtime
 * so incoming Telegram messages & /start events arrive automatically without clicking Sync.
 */
export function ensureTelegramAutoPoller() {
  if (globalForPoller.tgAutoPollerStarted) return;
  globalForPoller.tgAutoPollerStarted = true;

  setInterval(async () => {
    try {
      const liveConfigs = await prisma.telegramConfig.findMany({
        where: { isLiveMode: true, usePolling: true },
        select: { organizationId: true },
      });
      for (const cfg of liveConfigs) {
        await pollOrganizationUpdates(cfg.organizationId);
      }
    } catch {
      // Ignore transient errors
    }
  }, 2500);
}

