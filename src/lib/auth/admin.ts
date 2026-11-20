import "server-only";

import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import {
  isSupabasePrivilegedConfigured,
  isSupabasePublicConfigured,
} from "@/lib/config/env";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export type AdminAuthCheckResult =
  | { status: "authenticated"; admin: AuthenticatedAdmin }
  | { status: "unconfigured"; admin: null }
  | { status: "unauthenticated"; admin: null }
  | { status: "forbidden"; admin: null };

/**
 * Verifies the active Supabase Auth session AND checks that the authenticated
 * user is explicitly provisioned inside `public.admin_profiles`.
 *
 * Security rules:
 * - Never grants admin access to arbitrary Supabase Auth signups.
 * - Never falls back to mock authentication when Supabase is unconfigured.
 */
export async function getAuthenticatedAdmin(): Promise<AdminAuthCheckResult> {
  if (!isSupabasePublicConfigured()) {
    return { status: "unconfigured", admin: null };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { status: "unauthenticated", admin: null };
  }

  const profileClient = isSupabasePrivilegedConfigured()
    ? createSupabasePrivilegedClient()
    : supabase;

  const { data: profile, error: profileError } = await profileClient
    .from("admin_profiles")
    .select("id, name, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { status: "forbidden", admin: null };
  }

  return {
    status: "authenticated",
    admin: {
      id: profile.id,
      email: user.email ?? "",
      name: profile.name,
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
    },
  };
}

/**
 * Server Component guard for protected /admin/* routes.
 * Redirects unconfigured, unauthenticated, or non-admin users to /admin/login.
 */
export async function requireAuthenticatedAdmin(): Promise<AuthenticatedAdmin> {
  const result = await getAuthenticatedAdmin();

  if (result.status === "authenticated") {
    return result.admin;
  }

  if (result.status === "unconfigured") {
    redirect("/admin/login?reason=unconfigured");
  }

  if (result.status === "forbidden") {
    redirect("/admin/login?reason=forbidden");
  }

  redirect("/admin/login");
}

/**
 * Route Handler guard for all /api/admin/* endpoints.
 * Ensures every admin API verifies Supabase Auth AND `admin_profiles` membership on the server.
 */
export async function requireAdminApiAuth(): Promise<
  | { ok: true; admin: AuthenticatedAdmin }
  | { ok: false; response: NextResponse }
> {
  const result = await getAuthenticatedAdmin();

  if (result.status === "authenticated") {
    return { ok: true, admin: result.admin };
  }

  if (result.status === "unconfigured") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Konfigurasi Supabase belum tersedia." },
        { status: 503 },
      ),
    };
  }

  if (result.status === "forbidden") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Akses ditolak. Akun bukan administrator berwenang." },
        { status: 403 },
      ),
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: "Autentikasi administrator diperlukan." },
      { status: 401 },
    ),
  };
}

/**
 * Terminates the current administrator Supabase Auth session.
 */
export async function signOutAuthenticatedAdmin(): Promise<void> {
  if (!isSupabasePublicConfigured()) {
    return;
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
}
