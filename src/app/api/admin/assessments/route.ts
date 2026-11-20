import { NextResponse } from "next/server";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  createAssessmentWithInitialDraft,
  listAssessmentsWithVersions,
} from "@/lib/services/admin-assessments";
import { assessmentMutationSchema } from "@/lib/validators/admin";

export async function GET() {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  try {
    const assessments = await listAssessmentsWithVersions();
    return NextResponse.json({ assessments });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memuat daftar assessment.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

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
    const created = await createAssessmentWithInitialDraft({
      input: parsed.data,
      adminId: auth.admin.id,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal membuat assessment.",
      },
      { status: 400 },
    );
  }
}
