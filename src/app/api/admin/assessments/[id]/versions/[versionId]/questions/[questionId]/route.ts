import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  deleteDraftQuestion,
  updateDraftQuestion,
} from "@/lib/services/admin-assessments";
import { questionMutationSchema } from "@/lib/validators/admin";

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ id: string; versionId: string; questionId: string }>;
  },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { versionId, questionId } = await context.params;
  if (
    !z.string().uuid().safeParse(versionId).success ||
    !z.string().uuid().safeParse(questionId).success
  ) {
    return NextResponse.json(
      { error: "ID versi atau pertanyaan tidak valid." },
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
    const question = await updateDraftQuestion({
      versionId,
      questionId,
      input: parsed.data,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ question });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memperbarui pertanyaan.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: {
    params: Promise<{ id: string; versionId: string; questionId: string }>;
  },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { versionId, questionId } = await context.params;
  if (
    !z.string().uuid().safeParse(versionId).success ||
    !z.string().uuid().safeParse(questionId).success
  ) {
    return NextResponse.json(
      { error: "ID versi atau pertanyaan tidak valid." },
      { status: 400 },
    );
  }

  try {
    await deleteDraftQuestion({
      versionId,
      questionId,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menghapus pertanyaan draft.",
      },
      { status: 400 },
    );
  }
}
