import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import { validateAndPublishDraftVersion } from "@/lib/services/admin-assessments";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; versionId: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { id, versionId } = await context.params;
  if (
    !z.string().uuid().safeParse(id).success ||
    !z.string().uuid().safeParse(versionId).success
  ) {
    return NextResponse.json(
      { error: "ID assessment atau versi tidak valid." },
      { status: 400 },
    );
  }

  try {
    const version = await validateAndPublishDraftVersion({
      assessmentId: id,
      versionId,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ version });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal mempublikasikan assessment.",
      },
      { status: 400 },
    );
  }
}
