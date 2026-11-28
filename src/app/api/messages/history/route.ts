import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const url = req.nextUrl;
  const type = url.searchParams.get("type");
  const direction = url.searchParams.get("direction");
  const filesOnly = url.searchParams.get("filesOnly") === "true";
  const search = url.searchParams.get("search") || "";
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 15)));

  const where: any = { organizationId: user.organizationId };
  if (type) where.type = type;
  if (direction) where.direction = direction;
  if (filesOnly) {
    where.OR = [{ type: "DOCUMENT" }, { type: "IMAGE" }, { fileName: { not: null } }, { mediaUrl: { not: null } }];
  }
  if (search) {
    where.body = { contains: search };
  }

  const [total, messages] = await Promise.all([
    prisma.message.count({ where }),
    prisma.message.findMany({
      where,
      include: {
        contact: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            telegramChatId: true,
            telegramUsername: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return NextResponse.json({
    messages,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
