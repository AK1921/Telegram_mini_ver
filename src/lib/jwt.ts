import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "super-secure-production-jwt-secret-key-whatsapp-portal-2026-miniver";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "super-secure-refresh-jwt-secret-key-whatsapp-portal-2026-miniver";

export interface TokenPayload {
  userId: string;
  email: string;
  role: "OWNER" | "ADMIN" | "AGENT";
  organizationId: string;
  name: string;
}

export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "8h" });
}

export function signRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: "7d" });
}

export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

