import { NextResponse } from "next/server";
import { isSupabasePrivilegedConfigured } from "@/lib/config/env";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import { clearRecoveryCookie } from "@/lib/security/recovery-cookie";
import {
  EngineError,
  getAuthenticatedParticipantSession,
} from "@/lib/services/participant-engine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "public:session"),
    limit: 60,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Silakan coba lagi sebentar." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store, private",
        },
      },
    );
  }

  if (!isSupabasePrivilegedConfigured()) {
    return NextResponse.json(
      { error: "Layanan backend belum dikonfigurasi." },
      { status: 503 },
    );
  }

  try {
    const session = await getAuthenticatedParticipantSession();
    return NextResponse.json(session, {
      status: 200,
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    if (error instanceof EngineError) {
      const response = NextResponse.json(
        { code: error.code, error: error.message },
        {
          status: error.httpStatus,
          headers: { "Cache-Control": "no-store, private" },
        },
      );
      if (error.code === "UNAUTHORIZED") {
        clearRecoveryCookie(response);
      }
      return response;
    }

    return NextResponse.json(
      { error: "Gagal memuat sesi pengerjaan." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }
}
