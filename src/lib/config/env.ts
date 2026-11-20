import { z } from "zod";

export const DEFAULT_APP_NAME = "Internal Psychotest Platform";
export const DEFAULT_APP_TIMEZONE = "Asia/Jakarta";

function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

const supabaseUrlSchema = z.string().url();

export function getPublicAppConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";

  return {
    appName: process.env.NEXT_PUBLIC_APP_NAME?.trim() || DEFAULT_APP_NAME,
    appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
    supabaseUrl,
    supabasePublishableKey,
  };
}

export function getServerSupabaseSecretKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ""
  );
}

export function getAppTimezone(): string {
  const configured = process.env.APP_TIMEZONE?.trim();
  if (configured && isValidTimeZone(configured)) {
    return configured;
  }
  return DEFAULT_APP_TIMEZONE;
}

export function isSupabasePublicConfigured(): boolean {
  const { supabaseUrl, supabasePublishableKey } = getPublicAppConfig();
  return Boolean(
    supabaseUrl &&
      supabaseUrlSchema.safeParse(supabaseUrl).success &&
      supabasePublishableKey,
  );
}

export function isSupabasePrivilegedConfigured(): boolean {
  return Boolean(
    isSupabasePublicConfigured() && getServerSupabaseSecretKey().length > 0,
  );
}

/**
 * Backward-compatible alias for checking privileged server-side Supabase config.
 */
export const isSupabaseAdminConfigured = isSupabasePrivilegedConfigured;

export function getSupabaseConnectionStatus() {
  return {
    publicConfigured: isSupabasePublicConfigured(),
    privilegedConfigured: isSupabasePrivilegedConfigured(),
    timezone: getAppTimezone(),
  };
}
