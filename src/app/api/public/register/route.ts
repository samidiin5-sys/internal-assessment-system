import { NextResponse } from "next/server";
import { isSupabasePrivilegedConfigured } from "@/lib/config/env";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import { issueRecoverySessionCookie } from "@/lib/services/auto-resume";
import {
  EngineError,
  registerParticipantAndCreateFlow,
} from "@/lib/services/participant-engine";
import { publicRegisterSchema } from "@/lib/validators/public-engine";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "public:register"),
    limit: 20,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Terlalu banyak percobaan pendaftaran. Silakan tunggu sebentar.",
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

  if (!isSupabasePrivilegedConfigured()) {
    return NextResponse.json(
      { error: "Layanan penyimpanan belum dikonfigurasi." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = publicRegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data diri peserta tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await registerParticipantAndCreateFlow(parsed.data);

    const response = NextResponse.json(
      {
        flowStatus: result.flowStatus,
        targetPath:
          result.flowStatus === "pending_verification"
            ? "/assessment/pending"
            : "/assessment/instructions",
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store, private",
        },
      },
    );

    // Issue cryptographically random token (hash persisted in DB, raw only in HttpOnly cookie)
    await issueRecoverySessionCookie(response, result.flowId, 72);

    return response;
  } catch (error) {
    if (error instanceof EngineError) {
      return NextResponse.json(
        {
          code: error.code,
          error: error.message,
        },
        {
          status: error.httpStatus,
          headers: { "Cache-Control": "no-store, private" },
        },
      );
    }

    console.error(
      "[POST /api/public/register]",
      error instanceof Error ? error.message : "Unknown error",
    );

    return NextResponse.json(
      {
        error:
          "Terjadi kendala sementara saat memproses pendaftaran. Silakan coba lagi.",
      },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }
}
