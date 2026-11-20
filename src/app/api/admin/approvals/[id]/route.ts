import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import { resolveApprovalRequest } from "@/lib/services/admin-participants";
import { approvalDecisionSchema } from "@/lib/validators/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "ID permintaan tidak valid." },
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

  const parsed = approvalDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Keputusan atau alasan tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await resolveApprovalRequest({
      requestId: id,
      adminId: auth.admin.id,
      decision: parsed.data.decision,
      reason: parsed.data.reason,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyimpan keputusan persetujuan.",
      },
      { status: 400 },
    );
  }
}
