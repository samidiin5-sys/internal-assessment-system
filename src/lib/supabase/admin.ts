import "server-only";

import { createClient } from "@supabase/supabase-js";
import {
  getPublicAppConfig,
  getServerSupabaseSecretKey,
} from "@/lib/config/env";
import type { Database } from "@/types/database";

/**
 * Server-only privileged Supabase client using SUPABASE_SECRET_KEY (or legacy service_role key).
 * NEVER import this module into Client Components or expose the secret key to the browser.
 *
 * Intended strictly for vetted server-side operations:
 * - Public participant endpoints AFTER Zod validation, recovery token verification, and rate limiting
 * - Atomic database RPC execution restricted to privileged server roles
 */
export function createSupabasePrivilegedClient() {
  const { supabaseUrl } = getPublicAppConfig();
  const secretKey = getServerSupabaseSecretKey();

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "Supabase privileged server configuration is missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.",
    );
  }

  return createClient<Database>(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Alias retained for compatibility with Phase 1 naming.
 */
export const createSupabaseAdminClient = createSupabasePrivilegedClient;
