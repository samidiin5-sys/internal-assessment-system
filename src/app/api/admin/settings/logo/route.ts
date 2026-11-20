import { NextResponse } from "next/server";
import { requireAdminApiAuth } from "@/lib/auth/admin";
import {
  deletePlatformLogo,
  uploadPlatformLogo,
} from "@/lib/services/platform-settings";

export async function POST(request: Request) {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format unggahan tidak valid." },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "File logo wajib dipilih." },
      { status: 400 },
    );
  }

  try {
    const branding = await uploadPlatformLogo({
      file,
      adminId: auth.admin.id,
    });
    return NextResponse.json({ branding });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal mengunggah logo.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE() {
  const auth = await requireAdminApiAuth();
  if (!auth.ok) return auth.response;

  try {
    const branding = await deletePlatformLogo({ adminId: auth.admin.id });
    return NextResponse.json({ branding });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal menghapus logo.",
      },
      { status: 400 },
    );
  }
}
