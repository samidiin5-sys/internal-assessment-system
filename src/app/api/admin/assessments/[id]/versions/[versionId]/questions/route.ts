import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  createDraftQuestion,
  reorderDraftQuestions,
} from "@/lib/services/admin-assessments";
import {
  questionMutationSchema,
  reorderQuestionsSchema,
} from "@/lib/validators/admin";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; versionId: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { versionId } = await context.params;
  if (!z.string().uuid().safeParse(versionId).success) {
    return NextResponse.json(
      { error: "ID versi tidak valid." },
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

  const parsed = questionMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data pertanyaan tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const question = await createDraftQuestion({
      versionId,
      input: parsed.data,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ question }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal menambah pertanyaan.",
      },
      { status: 400 },
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string; versionId: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { versionId } = await context.params;
  if (!z.string().uuid().safeParse(versionId).success) {
    return NextResponse.json(
      { error: "ID versi tidak valid." },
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

  const parsed = reorderQuestionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Urutan pertanyaan tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    await reorderDraftQuestions({
      versionId,
      orderedQuestionIds: parsed.data.orderedQuestionIds,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengatur urutan pertanyaan.",
      },
      { status: 400 },
    );
  }
}
