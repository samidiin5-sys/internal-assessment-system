import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import { updateDraftInstructions } from "@/lib/services/admin-assessments";
import { versionInstructionsSchema } from "@/lib/validators/admin";

export async function PATCH(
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

  const parsed = versionInstructionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Format instruksi tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const version = await updateDraftInstructions({
      versionId,
      instructions: parsed.data,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ version });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memperbarui instruksi draft.",
      },
      { status: 400 },
    );
  }
}
