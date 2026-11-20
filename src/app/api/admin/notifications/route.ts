import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  getAdminNotifications,
  markNotificationRead,
} from "@/lib/services/admin-notifications";

const markReadSchema = z.object({
  notificationId: z.string().uuid().optional(),
  markAll: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const data = await getAdminNotifications(auth.admin.id);
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PATCH(request: Request) {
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

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter notifikasi tidak valid." },
      { status: 400 },
    );
  }

  try {
    await markNotificationRead({
      adminId: auth.admin.id,
      notificationId: parsed.data.notificationId,
      markAll: parsed.data.markAll,
    });
    const updated = await getAdminNotifications(auth.admin.id);
    return NextResponse.json(updated);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memperbarui notifikasi.",
      },
      { status: 500 },
    );
  }
}
