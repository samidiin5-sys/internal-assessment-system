import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicAppConfig } from "@/lib/config/env";
import { isCrossSiteApiMutation } from "@/lib/security/csrf";
import type { Database } from "@/types/database";

function isProtectedAdminRoute(pathname: string): boolean {
  if (pathname === "/admin/login") return false;
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/**
 * Refreshes the Supabase auth session on incoming requests and enforces
 * baseline route protection on /admin/* (deny-by-default).
 *
 * Full admin_profiles authorization is verified again on the server inside
 * src/lib/auth/admin.ts (never rely on middleware alone).
 */
export async function updateSupabaseSession(request: NextRequest) {
  if (isCrossSiteApiMutation(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas situs (cross-site) ditolak." },
      {
        status: 403,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }

  const { pathname } = request.nextUrl;
  const { supabaseUrl, supabasePublishableKey } = getPublicAppConfig();

  // Deny-by-default: even when Supabase is not configured yet, never allow
  // unauthenticated access into protected /admin/* pages.
  if (!supabaseUrl || !supabasePublishableKey) {
    if (isProtectedAdminRoute(pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/admin/login";
      loginUrl.searchParams.set("reason", "unconfigured");
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    supabaseUrl,
    supabasePublishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options: CookieOptions;
          }[],
        ) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtectedAdminRoute(pathname) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/admin/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}
