import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import { createNewDraftVersionFromLatest } from "@/lib/services/admin-assessments";

export async function POST(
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
    const draftVersion = await createNewDraftVersionFromLatest({
      assessmentId: id,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ version: draftVersion }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal membuat versi draft baru.",
      },
      { status: 400 },
    );
  }
}
