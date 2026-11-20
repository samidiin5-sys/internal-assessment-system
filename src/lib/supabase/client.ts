import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicAppConfig } from "@/lib/config/env";
import type { Database } from "@/types/database";

/**
 * Browser-side Supabase client.
 * Uses only the public publishable/anon key and relies strictly on PostgreSQL RLS.
 */
export function createSupabaseBrowserClient(): SupabaseClient<Database> {
  const { supabaseUrl, supabasePublishableKey } = getPublicAppConfig();

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      "Supabase public environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  // Align @supabase/ssr 0.6.x generic return type with @supabase/supabase-js 2.x SupabaseClient<Database>
  return createBrowserClient<Database>(
    supabaseUrl,
    supabasePublishableKey,
  ) as unknown as SupabaseClient<Database>;
}
