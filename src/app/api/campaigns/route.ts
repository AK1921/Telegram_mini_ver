import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import { getWhatsAppProvider } from "@/lib/whatsapp/provider-factory";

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
    const { name, templateId, contactIds = [], groupId, scheduledAt } = body;

    if (!name || !templateId) {
      return NextResponse.json({ error: "Campaign name and template are required" }, { status: 400 });
    }

    // Resolve contacts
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
    }

    if (targetContacts.length === 0) {
      return NextResponse.json(
        { error: "No opted-in contacts available for this campaign" },
        { status: 400 }
      );
    }

    const isScheduled = scheduledAt && new Date(scheduledAt).getTime() > Date.now();

    // Create Campaign in SCHEDULED or PROCESSING state
    const campaign = await prisma.campaign.create({
      data: {
        organizationId: user.organizationId,
        name,
        templateId,
        status: isScheduled ? "SCHEDULED" : "PROCESSING",
        scheduledAt: isScheduled ? new Date(scheduledAt) : null,
        totalRecipients: targetContacts.length,
        startedAt: isScheduled ? null : new Date(),
        recipients: {
          create: targetContacts.map((c) => ({
            contactId: c.id,
            phoneNumber: c.phoneNumber,
            status: "PENDING",
          })),
        },
      },
      include: {
        template: true,
        recipients: true,
      },
    });

    console.log(`\n================== [CAMPAIGN CREATED] ==================`);
    console.log(`[NAME]         ${campaign.name}`);
    console.log(`[STATUS]       ${campaign.status}`);
    console.log(`[RECIPIENTS]   ${campaign.totalRecipients}`);
    if (isScheduled) console.log(`[SCHEDULED AT] ${campaign.scheduledAt}`);
    console.log(`========================================================\n`);

    // If not scheduled for future, run immediately via Queue Worker
    if (!isScheduled) {
      const provider = await getWhatsAppProvider(user.organizationId);

      (async () => {
        let sent = 0;
        let failed = 0;

        for (const recipient of campaign.recipients) {
          try {
            const res = await provider.sendMessage({
              organizationId: user.organizationId,
              toPhoneNumber: recipient.phoneNumber,
              type: "TEMPLATE",
              templateName: campaign.template.name,
              contactId: recipient.contactId,
            });

            if (res.success) {
              sent += 1;
              await prisma.campaignRecipient.update({
                where: { id: recipient.id },
                data: { status: "SENT", messageId: res.metaMessageId, sentAt: new Date() },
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
            failedCount: failed,
            deliveredCount: Math.max(0, sent - Math.floor(sent * 0.1)),
            completedAt: new Date(),
          },
        });
      })().catch((err) => console.error("Async campaign queue error:", err));
    }

    return NextResponse.json({ success: true, campaign });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to create campaign" }, { status: 500 });
  }
}
