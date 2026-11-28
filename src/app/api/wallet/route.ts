import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const org = await prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: {
      walletBalance: true,
      currency: true,
      phoneQualityRating: true,
      messagingLimitTier: true,
      name: true,
    },
  });

  const transactions = await prisma.walletTransaction.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  // Calculate stats by category
  const marketingDebit = transactions
    .filter((t) => t.category === "MARKETING" && t.type === "DEBIT")
    .reduce((sum, t) => sum + t.amount, 0);

  const utilityDebit = transactions
    .filter((t) => t.category === "UTILITY" && t.type === "DEBIT")
    .reduce((sum, t) => sum + t.amount, 0);

  const authDebit = transactions
    .filter((t) => t.category === "AUTHENTICATION" && t.type === "DEBIT")
    .reduce((sum, t) => sum + t.amount, 0);

  const serviceDebit = transactions
    .filter((t) => t.category === "SERVICE" && t.type === "DEBIT")
    .reduce((sum, t) => sum + t.amount, 0);

  // Template usage logs
  const templateUsage = await prisma.template.findMany({
    where: { organizationId: user.organizationId },
    include: {
      _count: {
        select: { messages: true },
      },
    },
  });

  return NextResponse.json({
    balance: org?.walletBalance || 0,
    currency: org?.currency || "USD",
    transactions,
    breakdown: {
      marketing: Number(marketingDebit.toFixed(3)),
      utility: Number(utilityDebit.toFixed(3)),
      authentication: Number(authDebit.toFixed(3)),
      service: Number(serviceDebit.toFixed(3)),
      totalSpent: Number((marketingDebit + utilityDebit + authDebit + serviceDebit).toFixed(2)),
    },
    rates: {
      marketing: "$0.025 / msg",
      utility: "$0.015 / msg",
      authentication: "$0.030 / msg",
      service: "$0.008 / msg (inside 24h window)",
    },
    templateUsage: templateUsage.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category,
      status: t.status,
      totalDispatched: t._count.messages,
      estimatedCost: (
        t._count.messages *
        (t.category === "MARKETING" ? 0.025 : t.category === "AUTHENTICATION" ? 0.03 : 0.015)
      ).toFixed(2),
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["OWNER", "ADMIN"]);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const { amount = 50 } = await req.json();
    const topUpAmount = Number(amount);

    if (topUpAmount <= 0) {
      return NextResponse.json({ error: "Invalid top-up amount" }, { status: 400 });
    }

    const org = await prisma.organization.update({
      where: { id: user.organizationId },
      data: {
        walletBalance: { increment: topUpAmount },
      },
    });

    const tx = await prisma.walletTransaction.create({
      data: {
        organizationId: user.organizationId,
        amount: topUpAmount,
        type: "CREDIT",
        category: "TOP_UP",
        description: `Wallet recharge +$${topUpAmount.toFixed(2)} by ${user.name}`,
        balanceAfter: org.walletBalance,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.userId,
        userEmail: user.email,
        action: "WALLET_TOP_UP",
        entityType: "WALLET",
        detailsJson: JSON.stringify({ amount: topUpAmount, newBalance: org.walletBalance }),
      },
    });

    return NextResponse.json({ success: true, balance: org.walletBalance, transaction: tx });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

