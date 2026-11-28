import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getTelegramProvider } from "@/lib/telegram/provider-factory";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const campaigns = await prisma.campaign.findMany({
    where: { organizationId: user.organizationId },
    include: {
      template: { select: { name: true, category: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ campaigns });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const body = await req.json();
    const {
      name,
      messageText,
      documentUrl,
      fileName,
      contactIds = [],
      groupId,
      scheduledAt,
    } = body;

    if (!name || (!messageText && !documentUrl)) {
      return NextResponse.json(
        { error: "Campaign name and message text (or document URL) are required" },
        { status: 400 }
      );
    }

    let targetContacts: any[] = [];
    if (groupId) {
      const members = await prisma.contactGroupMember.findMany({
        where: { groupId },
        include: { contact: true },
      });
      targetContacts = members.map((m) => m.contact).filter((c) => c.optInStatus === "OPTED_IN");
    } else if (contactIds.length > 0) {
      targetContacts = await prisma.contact.findMany({
        where: {
          id: { in: contactIds },
          organizationId: user.organizationId,
          optInStatus: "OPTED_IN",
        },
      });
    } else {
      targetContacts = await prisma.contact.findMany({
        where: {
          organizationId: user.organizationId,
          optInStatus: "OPTED_IN",
        },
      });
    }

    if (targetContacts.length === 0) {
      return NextResponse.json(
        { error: "No opted-in Telegram subscribers available for this campaign" },
        { status: 400 }
      );
    }

    // Ensure a reusable Telegram Broadcast template record exists for schema relation
    let broadcastTemplate = await prisma.template.findFirst({
      where: { organizationId: user.organizationId, name: "telegram_broadcast" },
    });
    if (!broadcastTemplate) {
      broadcastTemplate = await prisma.template.create({
        data: {
          organizationId: user.organizationId,
          name: "telegram_broadcast",
          category: "UTILITY",
          language: "en",
          status: "APPROVED",
          componentsJson: JSON.stringify([{ type: "BODY", text: "{{1}}" }]),
        },
      });
    }

    const isScheduled = scheduledAt && new Date(scheduledAt).getTime() > Date.now();

    const campaign = await prisma.campaign.create({
      data: {
        organizationId: user.organizationId,
        name: String(name).trim(),
        templateId: broadcastTemplate.id,
        templateVariablesJson: JSON.stringify({ messageText, documentUrl, fileName }),
        status: isScheduled ? "SCHEDULED" : "PROCESSING",
        scheduledAt: isScheduled ? new Date(scheduledAt) : null,
        totalRecipients: targetContacts.length,
        startedAt: isScheduled ? null : new Date(),
        recipients: {
          create: targetContacts.map((c) => ({
            contactId: c.id,
            phoneNumber: c.telegramChatId || c.phoneNumber,
            status: "PENDING",
          })),
        },
      },
      include: { recipients: true },
    });

    if (!isScheduled) {
      const provider = await getTelegramProvider(user.organizationId);

      (async () => {
        let sent = 0;
        let failed = 0;

        for (const recipient of campaign.recipients) {
          const chatId = recipient.phoneNumber.replace(/^tg:/, "");
          try {
            const res = await provider.sendMessage({
              chatId,
              text: messageText || "",
              documentUrl: documentUrl || undefined,
              fileName: fileName || undefined,
            });

            if (res.success) {
              sent += 1;
              await prisma.campaignRecipient.update({
                where: { id: recipient.id },
                data: { status: "DELIVERED", messageId: res.telegramMessageId, sentAt: new Date() },
              });
              await prisma.message.create({
                data: {
                  organizationId: user.organizationId,
                  contactId: recipient.contactId,
                  direction: "OUTBOUND",
                  type: documentUrl ? "DOCUMENT" : "TEXT",
                  body: messageText || `[Document: ${fileName || documentUrl}]`,
                  mediaUrl: documentUrl || null,
                  fileName: fileName || null,
                  telegramMessageId: res.telegramMessageId || null,
                  status: "DELIVERED",
                },
              });
            } else {
              failed += 1;
              await prisma.campaignRecipient.update({
                where: { id: recipient.id },
                data: { status: "FAILED", errorMessage: res.errorReason },
              });
            }
          } catch (err: any) {
            failed += 1;
            await prisma.campaignRecipient.update({
              where: { id: recipient.id },
              data: { status: "FAILED", errorMessage: err.message },
            });
          }
        }

        await prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            status: "COMPLETED",
            sentCount: sent,
            deliveredCount: sent,
            failedCount: failed,
            completedAt: new Date(),
          },
        });
      })().catch((err) => console.error("Telegram campaign worker error:", err));
    }

    return NextResponse.json({ success: true, campaign });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to launch campaign" }, { status: 500 });
  }
}

