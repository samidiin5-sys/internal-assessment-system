import "server-only";

import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

export const RECOVERY_COOKIE_NAME = "psychotest_recovery";

export interface RecoveryCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  expires: Date;
}

/**
 * Builds hardened server-managed cookie attributes for Auto Resume.
 * - HttpOnly: prevents client-side JS/XSS from reading the credential.
 * - Secure: enabled automatically in production (HTTPS).
 * - SameSite=Lax: mitigates CSRF while preserving top-level navigation resume.
 */
export function buildRecoveryCookieOptions(
  expiresAt: string | Date,
): RecoveryCookieOptions {
  const expiryDate =
    typeof expiresAt === "string" ? new Date(expiresAt) : expiresAt;

  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiryDate,
  };
}

/**
 * Reads the opaque recovery credential from the incoming request's HttpOnly cookie.
 * Never logs or exposes the raw value.
 */
export async function readRecoveryCookieToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(RECOVERY_COOKIE_NAME)?.value?.trim();
  return value && value.length >= 16 ? value : null;
}

/**
 * Attaches a newly issued recovery token to an outgoing HTTP response via HttpOnly cookie.
 */
export function attachRecoveryCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: string | Date,
): void {
  response.cookies.set(
    RECOVERY_COOKIE_NAME,
    rawToken,
    buildRecoveryCookieOptions(expiresAt),
  );
}

/**
 * Clears the participant recovery cookie (e.g., when completed, expired, or revoked).
 */
export function clearRecoveryCookie(response: NextResponse): void {
  response.cookies.set(RECOVERY_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
