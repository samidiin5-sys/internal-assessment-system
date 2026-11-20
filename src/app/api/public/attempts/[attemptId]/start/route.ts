import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import {
  EngineError,
  startParticipantAttempt,
} from "@/lib/services/participant-engine";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> },
) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "public:attempt-start"),
    limit: 30,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Silakan tunggu sebentar." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store, private",
        },
      },
    );
  }

  const { attemptId } = await context.params;
  if (!z.string().uuid().safeParse(attemptId).success) {
    return NextResponse.json(
      { error: "ID pengerjaan tidak valid." },
      { status: 400 },
    );
  }

  try {
    const result = await startParticipantAttempt(attemptId);
    return NextResponse.json(
      {
        attemptId: result.attempt.id,
        status: result.attempt.status,
        startedAt: result.attempt.started_at,
        deadlineAt: result.attempt.deadline_at,
        serverNow: result.serverNow,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  } catch (error) {
    if (error instanceof EngineError) {
      return NextResponse.json(
        { code: error.code, error: error.message },
        {
          status: error.httpStatus,
          headers: { "Cache-Control": "no-store, private" },
        },
      );
    }

    return NextResponse.json(
      { error: "Gagal memulai pengerjaan assessment." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }
}
