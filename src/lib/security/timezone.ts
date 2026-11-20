import { getAppTimezone } from "@/lib/config/env";

/**
 * Returns the current business date formatted as YYYY-MM-DD
 * using the server's configured APP_TIMEZONE (default: Asia/Jakarta).
 */
export function getCurrentBusinessDate(referenceDate: Date = new Date()): string {
  const timeZone = getAppTimezone();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(referenceDate);
}

/**
 * Formats a timestamp for display in the configured business timezone.
 */
export function formatBusinessDateTime(
  value: Date | string,
  locale: string = "id-ID",
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const timeZone = getAppTimezone();

  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}
