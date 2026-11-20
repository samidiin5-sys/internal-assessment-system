import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import {
  EngineError,
  saveParticipantAnswer,
} from "@/lib/services/participant-engine";
import { publicAutosaveAnswerSchema } from "@/lib/validators/public-engine";

export const dynamic = "force-dynamic";

export async function PUT(
  request: Request,
  context: { params: Promise<{ attemptId: string }> },
) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "public:autosave"),
    limit: 180,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Frekuensi penyimpanan terlalu tinggi. Coba lagi sesaat lagi." },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format data jawaban tidak valid." },
      { status: 400 },
    );
  }

  const parsed = publicAutosaveAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Jawaban tidak memenuhi ketentuan.",
      },
      { status: 400 },
    );
  }

  try {
    const saved = await saveParticipantAnswer(attemptId, parsed.data);
    return NextResponse.json(
      {
        ok: true,
        savedAt: saved.savedAt,
        revision: saved.revision,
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
      { error: "Gagal menyimpan jawaban ke server." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }
}
