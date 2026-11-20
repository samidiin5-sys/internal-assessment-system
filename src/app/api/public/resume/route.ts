import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import { clearRecoveryCookie } from "@/lib/security/recovery-cookie";
import { resolveServerAutoResume } from "@/lib/services/auto-resume";

export const dynamic = "force-dynamic";

/**
 * Validates the participant's server-managed HttpOnly recovery cookie and
 * determines whether an unfinished assessment flow can be auto-resumed.
 */
export async function GET(request: Request) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "public:resume"),
    limit: 30,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        status: "error",
        message: "Terlalu banyak permintaan pemulihan. Silakan tunggu sebentar.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store, private",
        },
      },
    );
  }

  try {
    const resolution = await resolveServerAutoResume();

    const response = NextResponse.json(
      {
        status: resolution.status,
        targetPath: resolution.targetPath ?? null,
        attemptStatus: resolution.attemptStatus ?? null,
        deadlineAt: resolution.deadlineAt ?? null,
        remainingSeconds: resolution.remainingSeconds ?? null,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, private",
        },
      },
    );

    if (resolution.clearCookie) {
      clearRecoveryCookie(response);
    }

    return response;
  } catch {
    return NextResponse.json(
      {
        status: "error",
        message: "Gagal memverifikasi status sesi pengerjaan.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store, private",
        },
      },
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, private",
      },
    },
  );
  clearRecoveryCookie(response);
  return response;
}
