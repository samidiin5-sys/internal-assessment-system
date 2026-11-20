import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/auth/admin";

export async function GET() {
  const result = await getAuthenticatedAdmin();

  if (result.status === "unconfigured") {
    return NextResponse.json(
      { authenticated: false, status: "unconfigured" },
      { status: 503 },
    );
  }

  if (result.status !== "authenticated") {
    return NextResponse.json(
      { authenticated: false, status: result.status },
      { status: result.status === "forbidden" ? 403 : 401 },
    );
  }

  return NextResponse.json({
    authenticated: true,
    admin: result.admin,
  });
}
