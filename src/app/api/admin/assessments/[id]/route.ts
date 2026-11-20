import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  getAssessmentEditorPayload,
  updateAssessmentMetadata,
} from "@/lib/services/admin-assessments";
import { assessmentMutationSchema } from "@/lib/validators/admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "ID assessment tidak valid." },
      { status: 400 },
    );
  }

  try {
    const payload = await getAssessmentEditorPayload(id);
    if (!payload) {
      return NextResponse.json(
        { error: "Assessment tidak ditemukan." },
        { status: 404 },
      );
    }
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memuat detail assessment.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "ID assessment tidak valid." },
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

  const parsed = assessmentMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data assessment tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const assessment = await updateAssessmentMetadata({
      assessmentId: id,
      input: parsed.data,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ assessment });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memperbarui assessment.",
      },
      { status: 400 },
    );
  }
}
