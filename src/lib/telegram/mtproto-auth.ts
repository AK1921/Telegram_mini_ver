import crypto from "crypto";
import QRCode from "qrcode";
import { TelegramClient, Api } from "telegram";
import { StringSession } from "telegram/sessions";
import prisma from "../prisma";
import { encryptSecret, decryptSecret } from "../crypto";

interface PendingMtprotoAuth {
  id: string;
  userId: string;
  organizationId: string;
  method: "PHONE" | "QR";
  phoneNumber?: string;
  phoneCodeHash?: string;
  client: TelegramClient;
  qrUrl?: string;
  qrDataUrl?: string;
  qrStatus: "PENDING" | "AUTHORIZED" | "ERROR";
  qrError?: string;
  account?: any;
  expiresAt: number;
}

const globalForMtproto = globalThis as unknown as {
  mtprotoAuthStore?: Map<string, PendingMtprotoAuth>;
};

function getStore(): Map<string, PendingMtprotoAuth> {
  if (!globalForMtproto.mtprotoAuthStore) {
    globalForMtproto.mtprotoAuthStore = new Map();
  }
  // Purge expired entries
  const now = Date.now();
  for (const [k, v] of Array.from(globalForMtproto.mtprotoAuthStore.entries())) {
    if (v.expiresAt < now) {
      v.client.disconnect().catch(() => {});
      globalForMtproto.mtprotoAuthStore.delete(k);
    }
  }
  return globalForMtproto.mtprotoAuthStore;
}

export function getMtprotoCredentials() {
  const apiId = Number(process.env.TELEGRAM_API_ID || 0);
  const apiHash = String(process.env.TELEGRAM_API_HASH || "").trim();
  if (!apiId || !apiHash) {
    throw new Error("TELEGRAM_API_ID and TELEGRAM_API_HASH must be configured in .env");
  }
  return { apiId, apiHash };
}

async function saveAuthorizedSession(
  userId: string,
  organizationId: string,
  method: "PHONE" | "QR",
  client: TelegramClient,
  phoneNumber?: string
) {
  const me: any = await client.getMe();
  const savedSession = client.session.save() as unknown;
  const sessionString = typeof savedSession === "string" ? savedSession : "";
  const sessionEncrypted = encryptSecret(sessionString);

  const record = await prisma.telegramUserSession.upsert({
    where: { userId },
    update: {
      organizationId,
      phoneNumber: phoneNumber || me?.phone || null,
      telegramUserId: me?.id ? String(me.id) : null,
      username: me?.username || null,
      firstName: me?.firstName || null,
      lastName: me?.lastName || null,
      sessionEncrypted,
      authMethod: method,
      status: "ACTIVE",
    },
    create: {
      userId,
      organizationId,
      phoneNumber: phoneNumber || me?.phone || null,
      telegramUserId: me?.id ? String(me.id) : null,
      username: me?.username || null,
      firstName: me?.firstName || null,
      lastName: me?.lastName || null,
      sessionEncrypted,
      authMethod: method,
      status: "ACTIVE",
    },
    select: {
      id: true,
      phoneNumber: true,
      telegramUserId: true,
      username: true,
      firstName: true,
      lastName: true,
      authMethod: true,
      status: true,
      updatedAt: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action: "TELEGRAM_ACCOUNT_CONNECTED",
      entityType: "TELEGRAM_SESSION",
      entityId: record.id,
      detailsJson: JSON.stringify({
        method,
        telegramUserId: record.telegramUserId,
        username: record.username,
      }),
    },
  });

  return record;
}

export async function startPhoneLogin(userId: string, organizationId: string, phoneNumber: string) {
  const { apiId, apiHash } = getMtprotoCredentials();
  const cleanPhone = phoneNumber.trim();
  const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
    connectionRetries: 3,
  });
  await client.connect();

  const sent: any = await client.invoke(
    new Api.auth.SendCode({
      phoneNumber: cleanPhone,
      apiId,
      apiHash,
      settings: new Api.CodeSettings({}),
    })
  );

  const authId = crypto.randomBytes(16).toString("hex");
  getStore().set(authId, {
    id: authId,
    userId,
    organizationId,
    method: "PHONE",
    phoneNumber: cleanPhone,
    phoneCodeHash: sent.phoneCodeHash,
    client,
    qrStatus: "PENDING",
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return { authId };
}

export async function verifyPhoneLoginCode(authId: string, userId: string, code: string) {
  const entry = getStore().get(authId);
  if (!entry || entry.userId !== userId || entry.method !== "PHONE") {
    throw new Error("Verification session expired or unauthorized. Please request a new code.");
  }

  try {
    await entry.client.invoke(
      new Api.auth.SignIn({
        phoneNumber: entry.phoneNumber!,
        phoneCodeHash: entry.phoneCodeHash!,
        phoneCode: code.trim(),
      })
    );

    const account = await saveAuthorizedSession(
      userId,
      entry.organizationId,
      "PHONE",
      entry.client,
      entry.phoneNumber
    );
    await entry.client.disconnect().catch(() => {});
    getStore().delete(authId);
    return { requires2FA: false, account };
  } catch (err: any) {
    const msg = String(err?.errorMessage || err?.message || "");
    if (msg.includes("SESSION_PASSWORD_NEEDED")) {
      return { requires2FA: true };
    }
    throw err;
  }
}

export async function verifyPhone2FA(authId: string, userId: string, password: string) {
  const entry = getStore().get(authId);
  if (!entry || entry.userId !== userId || entry.method !== "PHONE") {
    throw new Error("2FA session expired or unauthorized. Please start again.");
  }

  const { apiId, apiHash } = getMtprotoCredentials();
  await entry.client.signInWithPassword(
    { apiId, apiHash },
    {
      password: async () => password,
      onError: async (err) => {
        throw err;
      },
    }
  );

  const account = await saveAuthorizedSession(
    userId,
    entry.organizationId,
    "PHONE",
    entry.client,
    entry.phoneNumber
  );
  await entry.client.disconnect().catch(() => {});
  getStore().delete(authId);
  return { account };
}

export async function startQrLogin(userId: string, organizationId: string) {
  const { apiId, apiHash } = getMtprotoCredentials();
  const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
    connectionRetries: 3,
  });
  await client.connect();

  const authId = crypto.randomBytes(16).toString("hex");
  const entry: PendingMtprotoAuth = {
    id: authId,
    userId,
    organizationId,
    method: "QR",
    client,
    qrStatus: "PENDING",
    expiresAt: Date.now() + 3 * 60 * 1000,
  };
  getStore().set(authId, entry);

  let resolveQrReady!: (qrUrl: string) => void;
  const qrReadyPromise = new Promise<string>((resolve) => {
    resolveQrReady = resolve;
  });

  // Run QR auth flow in background while returning first QR code immediately
  client
    .signInUserWithQrCode(
      { apiId, apiHash },
      {
        qrCode: async (code) => {
          const tokenB64 = Buffer.from(code.token).toString("base64url");
          const qrUrl = `tg://login?token=${tokenB64}`;
          entry.qrUrl = qrUrl;
          entry.qrDataUrl = await QRCode.toDataURL(qrUrl, { width: 260, margin: 2 });
          resolveQrReady(qrUrl);
        },
        onError: async (err) => {
          entry.qrStatus = "ERROR";
          entry.qrError = err?.message || "QR authentication failed";
          return true;
        },
      }
    )
    .then(async () => {
      entry.account = await saveAuthorizedSession(userId, organizationId, "QR", client);
      entry.qrStatus = "AUTHORIZED";
      await client.disconnect().catch(() => {});
    })
    .catch((err) => {
      entry.qrStatus = "ERROR";
      entry.qrError = err?.message || "QR login failed";
    });

  await Promise.race([
    qrReadyPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out generating Telegram QR")), 15000)),
  ]);

  return {
    authId,
    qrDataUrl: entry.qrDataUrl,
  };
}

export function getQrLoginStatus(authId: string, userId: string) {
  const entry = getStore().get(authId);
  if (!entry || entry.userId !== userId) {
    return { status: "EXPIRED" as const };
  }
  if (entry.qrStatus === "AUTHORIZED") {
    const account = entry.account;
    getStore().delete(authId);
    return { status: "AUTHORIZED" as const, account };
  }
  if (entry.qrStatus === "ERROR") {
    const error = entry.qrError;
    getStore().delete(authId);
    return { status: "ERROR" as const, error };
  }
  return {
    status: "PENDING" as const,
    qrDataUrl: entry.qrDataUrl,
  };
}

/**
 * Resolves a phone number via the connected MTProto Telegram account and sends
 * the 6-digit OTP directly inside Telegram (no SMS provider needed).
 */
export async function sendTelegramOtpViaMtproto(
  organizationId: string,
  phoneNumber: string,
  code: string,
  firstName = "Subscriber"
): Promise<{
  sent: boolean;
  error?: string;
  telegramUser?: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
    phone: string;
  };
}> {
  const sessionRow = await prisma.telegramUserSession.findFirst({
    where: { organizationId, status: "ACTIVE" },
    orderBy: { updatedAt: "desc" },
  });

  if (!sessionRow || !sessionRow.sessionEncrypted) {
    return {
      sent: false,
      error: "No Telegram account connected. Please connect your Telegram account in 'Telegram Account' first.",
    };
  }

  const sessionString = decryptSecret(sessionRow.sessionEncrypted);
  if (!sessionString) {
    return { sent: false, error: "Stored Telegram session could not be decrypted. Please reconnect." };
  }

  const { apiId, apiHash } = getMtprotoCredentials();
  const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
    connectionRetries: 3,
  });

  try {
    await client.connect();
    const cleanPhone = phoneNumber.trim().startsWith("+") ? phoneNumber.trim() : `+${phoneNumber.trim()}`;

    const imported: any = await client.invoke(
      new Api.contacts.ImportContacts({
        contacts: [
          new Api.InputPhoneContact({
            clientId: BigInt(Date.now()) as any,
            phone: cleanPhone,
            firstName: firstName || "Subscriber",
            lastName: "",
          }),
        ],
      })
    );

    const tgUser = imported?.users?.[0];
    if (!tgUser) {
      return {
        sent: false,
        error: `No Telegram account found for ${cleanPhone}. Make sure the number is registered on Telegram.`,
      };
    }

    await client.sendMessage(tgUser, {
      message: `🔐 Telegram Portal Verification Code\n\nYour 6-digit OTP is: ${code}\n\nValid for 5 minutes.`,
    });

    return {
      sent: true,
      telegramUser: {
        id: String(tgUser.id),
        username: tgUser.username || "",
        firstName: tgUser.firstName || "",
        lastName: tgUser.lastName || "",
        phone: tgUser.phone ? `+${String(tgUser.phone).replace(/^\+/, "")}` : cleanPhone,
      },
    };
  } catch (err: any) {
    return {
      sent: false,
      error: err?.errorMessage || err?.message || "Failed to send OTP via Telegram",
    };
  } finally {
    await client.disconnect().catch(() => {});
  }
}

/**
 * Direct MTProto phone login for unauthenticated users on /login.
 * Sends Telegram's official login code directly to their Telegram app using API_ID + API_HASH
 * without requiring any pre-connected Telegram account.
 */
export async function startPublicPhoneLogin(phoneNumber: string) {
  const { apiId, apiHash } = getMtprotoCredentials();
  const cleanPhone = phoneNumber.trim().startsWith("+")
    ? phoneNumber.trim()
    : `+${phoneNumber.trim()}`;

  const client = new TelegramClient(new StringSession(""), apiId, apiHash, {
    connectionRetries: 3,
  });
  await client.connect();

  const sent: any = await client.invoke(
    new Api.auth.SendCode({
      phoneNumber: cleanPhone,
      apiId,
      apiHash,
      settings: new Api.CodeSettings({}),
    })
  );

  const authId = crypto.randomBytes(16).toString("hex");
  getStore().set(authId, {
    id: authId,
    userId: "PUBLIC_LOGIN",
    organizationId: "",
    method: "PHONE",
    phoneNumber: cleanPhone,
    phoneCodeHash: sent.phoneCodeHash,
    client,
    qrStatus: "PENDING",
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  return { authId, phoneNumber: cleanPhone };
}

export async function verifyPublicPhoneCode(authId: string, code: string) {
  const entry = getStore().get(authId);
  if (!entry || entry.userId !== "PUBLIC_LOGIN") {
    throw new Error("Verification session expired. Please request a new code.");
  }

  try {
    await entry.client.invoke(
      new Api.auth.SignIn({
        phoneNumber: entry.phoneNumber!,
        phoneCodeHash: entry.phoneCodeHash!,
        phoneCode: code.trim(),
      })
    );

    const me: any = await entry.client.getMe();
    const saved = entry.client.session.save() as unknown;
    const sessionString = typeof saved === "string" ? saved : "";
    await entry.client.disconnect().catch(() => {});
    getStore().delete(authId);

    return {
      requires2FA: false,
      telegramUser: {
        id: String(me.id),
        username: me.username || "",
        firstName: me.firstName || "",
        lastName: me.lastName || "",
        phone: entry.phoneNumber || (me.phone ? `+${me.phone}` : ""),
        sessionString,
      },
    };
  } catch (err: any) {
    const msg = String(err?.errorMessage || err?.message || "");
    if (msg.includes("SESSION_PASSWORD_NEEDED")) {
      return { requires2FA: true };
    }
    throw err;
  }
}

export async function verifyPublic2FA(authId: string, password: string) {
  const entry = getStore().get(authId);
  if (!entry || entry.userId !== "PUBLIC_LOGIN") {
    throw new Error("2FA session expired. Please request a new code.");
  }

  const { apiId, apiHash } = getMtprotoCredentials();
  await entry.client.signInWithPassword(
    { apiId, apiHash },
    {
      password: async () => password,
      onError: async (err) => {
        throw err;
      },
    }
  );

  const me: any = await entry.client.getMe();
  const saved = entry.client.session.save() as unknown;
  const sessionString = typeof saved === "string" ? saved : "";
  await entry.client.disconnect().catch(() => {});
  getStore().delete(authId);

  return {
    telegramUser: {
      id: String(me.id),
      username: me.username || "",
      firstName: me.firstName || "",
      lastName: me.lastName || "",
      phone: entry.phoneNumber || (me.phone ? `+${me.phone}` : ""),
      sessionString,
    },
  };
}
