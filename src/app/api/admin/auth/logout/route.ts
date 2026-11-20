import { NextResponse } from "next/server";
import { signOutAuthenticatedAdmin } from "@/lib/auth/admin";

export async function POST() {
  await signOutAuthenticatedAdmin();
  return NextResponse.json({ ok: true });
}
