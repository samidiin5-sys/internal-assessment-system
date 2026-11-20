import { NextResponse } from "next/server";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  getPlatformBranding,
  updatePlatformName,
} from "@/lib/services/platform-settings";
import { platformSettingsSchema } from "@/lib/validators/admin";

export async function GET() {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  const branding = await getPlatformBranding();
  return NextResponse.json({ branding });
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

  const parsed = platformSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Nama platform tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const branding = await updatePlatformName({
      platformName: parsed.data.platform_name,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ branding });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal memperbarui pengaturan platform.",
      },
      { status: 400 },
    );
  }
}
