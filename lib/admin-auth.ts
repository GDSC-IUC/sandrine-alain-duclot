import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "wedding_admin_session";

const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;
const SESSION_DURATION_MS = SESSION_DURATION_SECONDS * 1000;

interface AdminEnvConfig {
  password: string;
  secret: string;
}

interface AdminSessionPayload {
  role: "admin";
  exp: number;
}

function getAdminEnvConfig(): AdminEnvConfig | null {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;

  if (
    typeof password !== "string" ||
    password.trim().length === 0 ||
    typeof secret !== "string" ||
    secret.trim().length === 0
  ) {
    return null;
  }

  return { password, secret };
}

export function isAdminEnvConfigured(): boolean {
  return getAdminEnvConfig() !== null;
}

export function verifyAdminPassword(input: string): boolean {
  const config = getAdminEnvConfig();
  if (!config || typeof input !== "string" || input.length === 0) {
    return false;
  }

  // Hash both values to fixed-length 32-byte digests so timingSafeEqual never throws on length mismatch.
  const inputHash = createHash("sha256").update(input, "utf8").digest();
  const expectedHash = createHash("sha256").update(config.password, "utf8").digest();

  return timingSafeEqual(inputHash, expectedHash);
}

export function createAdminSessionToken(): string {
  const config = getAdminEnvConfig();
  if (!config) {
    throw new Error("Admin environment variables are not configured.");
  }

  const payload: AdminSessionPayload = {
    role: "admin",
    exp: Date.now() + SESSION_DURATION_MS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", config.secret)
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(token?: string): boolean {
  const config = getAdminEnvConfig();
  if (!config || typeof token !== "string" || token.length === 0) {
    return false;
  }

  const dotIndex = token.indexOf(".");
  if (
    dotIndex <= 0 ||
    dotIndex !== token.lastIndexOf(".") ||
    dotIndex === token.length - 1
  ) {
    return false;
  }

  const encodedPayload = token.slice(0, dotIndex);
  const providedSignature = token.slice(dotIndex + 1);

  const expectedSignature = createHmac("sha256", config.secret)
    .update(encodedPayload)
    .digest("base64url");

  const providedBuffer = Buffer.from(providedSignature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");

  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return false;
  }

  try {
    const decodedPayload = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(decodedPayload);

    if (typeof parsed !== "object" || parsed === null) {
      return false;
    }

    const record = parsed as Record<string, unknown>;
    return (
      record.role === "admin" &&
      typeof record.exp === "number" &&
      Number.isFinite(record.exp) &&
      record.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
    return verifyAdminSessionToken(token);
  } catch {
    return false;
  }
}

export function getAdminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}
