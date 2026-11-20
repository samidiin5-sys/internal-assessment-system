import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import { setPrimaryAttemptForFlowAssessment } from "@/lib/services/admin-participants";
import { primaryAttemptUpdateSchema } from "@/lib/validators/reports";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { id: participantId } = await context.params;
  if (!z.string().uuid().safeParse(participantId).success) {
    return NextResponse.json(
      { error: "ID peserta tidak valid." },
      { status: 400 },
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

  const parsed = primaryAttemptUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Data penentuan attempt utama tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await setPrimaryAttemptForFlowAssessment({
      participantId,
      flowAssessmentId: parsed.data.flowAssessmentId,
      attemptId: parsed.data.attemptId,
      adminId: auth.admin.id,
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menetapkan attempt utama.",
      },
      { status: 400, headers: { "Cache-Control": "no-store, private" } },
    );
  }
}
