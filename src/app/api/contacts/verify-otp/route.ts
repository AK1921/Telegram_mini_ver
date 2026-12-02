import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";
import { sendTelegramOtpViaMtproto } from "@/lib/telegram/mtproto-auth";

function last10(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

const globalForProfiles = globalThis as unknown as {
  pendingTgProfiles?: Map<string, any>;
};
function getProfileStore() {
  if (!globalForProfiles.pendingTgProfiles) {
    globalForProfiles.pendingTgProfiles = new Map();
  }
  return globalForProfiles.pendingTgProfiles;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const action = body.action || "send";
    const phoneNumber = String(body.phoneNumber || "").trim();
    const digits = last10(phoneNumber);

    if (!digits || digits.length < 6) {
      return NextResponse.json({ error: "Enter a valid phone number with country code" }, { status: 400 });
    }

    const contacts = await prisma.contact.findMany({
      where: { organizationId: user.organizationId },
    });

    const matched = contacts.find(
      (c) =>
        last10(c.phoneNumber) === digits ||
        (c.telegramChatId && c.telegramChatId === phoneNumber)
    );

    if (action === "send") {
      const key = matched?.telegramChatId || `phone:${digits}`;
      const code = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash("sha256").update(code).digest("hex");
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

      await prisma.telegramOtp.create({
        data: {
          chatId: key,
          username: matched?.telegramUsername || null,
          codeHash,
          expiresAt,
        },
      });

      const tgConfig = await prisma.telegramConfig.findUnique({
        where: { organizationId: user.organizationId },
        select: { botUsername: true },
      });

      // 1. If already linked to the Bot, send OTP via Bot DM
      let sentViaBot = false;
      if (matched?.telegramChatId) {
        const provider = await getTelegramProvider(user.organizationId);
        if (provider.isLive) {
          const sendRes = await provider.sendMessage({
            chatId: matched.telegramChatId,
            text: `🔐 <b>Subscriber Verification Code</b>\n\nYour 6-digit OTP is: <code>${code}</code>\n\nValid for 5 minutes.`,
            parseMode: "HTML",
          });
          sentViaBot = Boolean(sendRes.success);
        }
      }

      // 2. Otherwise resolve the phone number directly on Telegram via connected MTProto account and send OTP in Telegram
      let mtprotoRes: Awaited<ReturnType<typeof sendTelegramOtpViaMtproto>> | null = null;
      if (!sentViaBot) {
        mtprotoRes = await sendTelegramOtpViaMtproto(
          user.organizationId,
          phoneNumber,
          code,
          String(body.name || "Subscriber")
        );
        if (mtprotoRes.sent && mtprotoRes.telegramUser) {
          getProfileStore().set(key, mtprotoRes.telegramUser);
        } else {
          return NextResponse.json(
            {
              error:
                mtprotoRes.error ||
                "Could not send OTP in Telegram. Connect your Telegram account in 'Telegram Account' first.",
              botLink: tgConfig?.botUsername
                ? `https://t.me/${tgConfig.botUsername}?start=linkphone_${digits}`
                : null,
            },
            { status: 400 }
          );
        }
      }

      return NextResponse.json({
        success: true,
        otpKey: key,
        deliveryChannel: sentViaBot ? "TELEGRAM_BOT" : "TELEGRAM_MTPROTO",
        botLink: tgConfig?.botUsername
          ? `https://t.me/${tgConfig.botUsername}?start=linkphone_${digits}`
          : null,
        message: "6-digit verification OTP sent directly inside Telegram!",
      });
    }

    if (action === "verify") {
      const code = String(body.code || "").trim();
      const otpKey = String(body.otpKey || matched?.telegramChatId || `phone:${digits}`);
      if (!code) {
        return NextResponse.json({ error: "Enter the 6-digit OTP code" }, { status: 400 });
      }

      const codeHash = crypto.createHash("sha256").update(code).digest("hex");
      const otp = await prisma.telegramOtp.findFirst({
        where: {
          chatId: { in: [otpKey, `phone:${digits}`, matched?.telegramChatId || ""] },
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!otp || otp.codeHash !== codeHash) {
        return NextResponse.json({ error: "Invalid or expired OTP code" }, { status: 401 });
      }

      await prisma.telegramOtp.update({
        where: { id: otp.id },
        data: { usedAt: new Date() },
      });

      const resolvedTg = getProfileStore().get(otpKey);
      getProfileStore().delete(otpKey);

      const inviteToken = crypto.randomBytes(8).toString("hex");
      if (matched) {
        await prisma.contact.update({
          where: { id: matched.id },
          data: { phoneVerified: true, inviteToken },
        });
      }

      const tgConfig = await prisma.telegramConfig.findUnique({
        where: { organizationId: user.organizationId },
        select: { botUsername: true },
      });

      const fullName =
        matched?.name ||
        [resolvedTg?.firstName, resolvedTg?.lastName].filter(Boolean).join(" ") ||
        String(body.name || "").trim();

      return NextResponse.json({
        success: true,
        verified: true,
        inviteUrl: tgConfig?.botUsername
          ? `https://t.me/${tgConfig.botUsername}?start=link_${inviteToken}`
          : null,
        subscriber: {
          id: matched?.id || null,
          name: fullName,
          phoneNumber: matched?.phoneNumber || resolvedTg?.phone || phoneNumber,
          telegramChatId: matched?.telegramChatId || resolvedTg?.id || "",
          telegramUsername: matched?.telegramUsername || resolvedTg?.username || "",
          optInStatus: matched?.optInStatus || "UNCONFIRMED",
          phoneVerified: true,
        },
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "OTP verification error" }, { status: 500 });
  }
}
