import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const RECOVERY_TOKEN_BYTES = 32; // 256-bit cryptographic entropy

/**
 * Generates an unpredictable, URL-safe recovery token without embedding any
 * participant PII. Only the SHA-256 hash should ever be persisted in the database.
 */
export function generateRecoveryToken(): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = randomBytes(RECOVERY_TOKEN_BYTES).toString("base64url");
  const tokenHash = hashRecoveryToken(rawToken);
  return { rawToken, tokenHash };
}

/**
 * Computes a lowercase 64-char SHA-256 hex digest suitable for matching
 * recovery_tokens.token_hash in PostgreSQL.
 */
export function hashRecoveryToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}

/**
 * Constant-time comparison between a raw token and a stored SHA-256 hex digest.
 */
export function verifyRecoveryTokenHash(
  rawToken: string,
  expectedHash: string,
): boolean {
  if (!/^[a-f0-9]{64}$/.test(expectedHash)) {
    return false;
  }

  const computed = Buffer.from(hashRecoveryToken(rawToken), "hex");
  const expected = Buffer.from(expectedHash, "hex");

  if (computed.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(computed, expected);
}
