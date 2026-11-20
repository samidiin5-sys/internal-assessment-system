import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import { clearRecoveryCookie } from "@/lib/security/recovery-cookie";
import {
  EngineError,
  submitParticipantAttempt,
} from "@/lib/services/participant-engine";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> },
) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "public:attempt-submit"),
    limit: 20,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan pengiriman. Tunggu sesaat." },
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
    const result = await submitParticipantAttempt(attemptId);

    const response = NextResponse.json(
      {
        attemptId: result.attempt.id,
        status: result.attempt.status,
        completionReason: result.attempt.completion_reason,
        completedAt: result.attempt.completed_at,
        allFlowCompleted: result.allFlowCompleted,
        hasNextAssessment: result.hasNextAssessment,
        alreadyCompleted: result.alreadyCompleted,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      },
    );

    if (result.allFlowCompleted) {
      clearRecoveryCookie(response);
    }

    return response;
  } catch (error) {
    if (error instanceof EngineError) {
      return NextResponse.json(
        {
          code: error.code,
          error: error.message,
          ...(error.details ?? {}),
        },
        {
          status: error.httpStatus,
          headers: { "Cache-Control": "no-store, private" },
        },
      );
    }

    return NextResponse.json(
      { error: "Gagal mengirim dan mengunci jawaban." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }
}
