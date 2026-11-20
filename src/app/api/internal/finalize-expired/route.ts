import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isSupabasePrivilegedConfigured } from "@/lib/config/env";
import { attemptService } from "@/lib/services/foundation";

export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(request: Request): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret || configuredSecret.length < 16) {
    return false;
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) return false;

  const provided = Buffer.from(match[1].trim(), "utf8");
  const expected = Buffer.from(configuredSecret, "utf8");
  if (provided.length !== expected.length) return false;

  return timingSafeEqual(provided, expected);
}

/**
 * Protected scheduled-job endpoint for offline deadline auto-finalization.
 * Executes PostgreSQL `public.finalize_expired_attempts()` safely & idempotently.
 *
 * Requires `Authorization: Bearer <CRON_SECRET>` (minimum 16 characters).
 */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: "Unauthorized cron invocation." },
      { status: 401 },
    );
  }

  if (!isSupabasePrivilegedConfigured()) {
    return NextResponse.json(
      { error: "Supabase privileged configuration missing." },
      { status: 503 },
    );
  }

  try {
    const finalizedCount = await attemptService.finalizeExpiredAttemptsBatch();
    return NextResponse.json(
      {
        ok: true,
        finalizedCount,
        executedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to run offline expiration sweep." },
      { status: 500 },
    );
  }
}
