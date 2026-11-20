import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getPublicAppConfig } from "@/lib/config/env";
import type { Database } from "@/types/database";

/**
 * Server-side Supabase client bound to the incoming request's cookies.
 * Used for Server Components and Route Handlers acting under the authenticated session.
 */
export async function createSupabaseServerClient(): Promise<
  SupabaseClient<Database>
> {
  const { supabaseUrl, supabasePublishableKey } = getPublicAppConfig();

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Supabase public environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  const cookieStore = await cookies();

  // Align @supabase/ssr 0.6.x generic return type with @supabase/supabase-js 2.x SupabaseClient<Database>
  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[],
      ) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where cookie mutation is not permitted.
          // Session refresh is handled in middleware.
        }
      },
    },
  }) as unknown as SupabaseClient<Database>;
}
