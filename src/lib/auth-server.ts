import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken, TokenPayload } from "./jwt";
import prisma from "./prisma";

export async function getSessionUser(req: NextRequest): Promise<TokenPayload | null> {
  // Check authorization header first
  const authHeader = req.headers.get("authorization");
  let token = "";
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7);
  } else {
    // Check cookies
    const cookieToken = req.cookies.get("wa_token")?.value;
    if (cookieToken) {
      token = cookieToken;
    }
  }

  if (!token) return null;
  return verifyAccessToken(token);
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: Array<"OWNER" | "ADMIN" | "AGENT">
): Promise<{ user: TokenPayload } | { response: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Unauthorized: Please log in to continue." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      response: NextResponse.json(
        { error: "Forbidden: You do not have permission to access this resource." },
        { status: 403 }
      ),
    };
  }

  return { user };
}

export async function requireOwner(req: NextRequest) {
  return requireAuth(req, ["OWNER"]);
}

