import { NextResponse } from "next/server";
import {
  isSupabasePrivilegedConfigured,
  isSupabasePublicConfigured,
} from "@/lib/config/env";
import {
  checkRateLimit,
  getClientRateLimitKey,
} from "@/lib/security/rate-limit";
import { createSupabasePrivilegedClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminLoginSchema } from "@/lib/validators/admin-auth";

export async function POST(request: Request) {
  const rate = checkRateLimit({
    key: getClientRateLimitKey(request, "admin:login"),
    limit: 10,
    windowMs: 60 * 1000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Terlalu banyak percobaan login. Silakan tunggu sebentar sebelum mencoba lagi.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSeconds),
          "Cache-Control": "no-store, private",
        },
      },
    );
  }

  if (!isSupabasePublicConfigured()) {
    return NextResponse.json(
      {
        error:
          "Koneksi Supabase belum dikonfigurasi. Lengkapi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY terlebih dahulu.",
      },
      { status: 503 },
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

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Email atau kata sandi tidak valid.",
      },
      { status: 400 },
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: authData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

  if (signInError || !authData.user) {
    if (process.env.NODE_ENV !== "production" && signInError) {
      console.error("[admin-auth/login]", {
        code: signInError.code,
        status: signInError.status,
        message: signInError.message,
      });
    }

    if (signInError?.code === "email_not_confirmed") {
      return NextResponse.json(
        {
          error:
            "Email administrator belum dikonfirmasi di Supabase Auth. Centang Auto Confirm User atau konfirmasi akun di Supabase.",
        },
        { status: 401 },
      );
    }

    if (signInError?.code === "email_provider_disabled") {
      return NextResponse.json(
        {
          error:
            "Provider Email di Supabase Authentication sedang nonaktif. Aktifkan kembali Email provider (tetap matikan Allow new users to sign up).",
        },
        { status: 403 },
      );
    }

    const devDetail =
      process.env.NODE_ENV !== "production" && signInError
        ? ` [dev: ${signInError.code ?? signInError.status ?? "auth_error"} — ${signInError.message}]`
        : "";

    return NextResponse.json(
      { error: `Kredensial administrator tidak valid.${devDetail}` },
      { status: 401 },
    );
  }

  // Strictly verify the authenticated account is provisioned in admin_profiles.
  // Use the server-only privileged client after Auth verification to avoid
  // same-request cookie propagation races immediately following signInWithPassword.
  const profileClient = isSupabasePrivilegedConfigured()
    ? createSupabasePrivilegedClient()
    : supabase;

  const { data: adminProfile, error: profileError } = await profileClient
    .from("admin_profiles")
    .select("id, name")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError || !adminProfile) {
    if (process.env.NODE_ENV !== "production" && profileError) {
      console.error("[admin-auth/login:profile]", profileError);
    }
    const devDetail =
      process.env.NODE_ENV !== "production"
        ? ` [dev: uid=${authData.user.id}, err=${profileError ? `${profileError.code ?? ""}:${profileError.message}` : "row_not_found"}]`
        : "";
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        error: `Akun ini tidak terdaftar sebagai administrator yang berwenang.${devDetail}`,
      },
      { status: 403 },
    );
  }

  return NextResponse.json({
    admin: {
      id: adminProfile.id,
      name: adminProfile.name,
      email: authData.user.email ?? "",
    },
  });
}
