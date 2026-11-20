const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Defense-in-depth Same-Origin CSRF check for cookie-authenticated API mutations
 * (`/api/admin/*` and `/api/public/*`).
 *
 * - Rejects requests with `Sec-Fetch-Site: cross-site`.
 * - When an `Origin` header is present, verifies its host matches the request host
 *   (respecting `x-forwarded-host` behind trusted reverse proxies).
 * - Does not block `/api/internal/*` (authenticated via Bearer CRON_SECRET).
 */
export function isCrossSiteApiMutation(request: {
  method: string;
  headers: Headers;
  nextUrl: { pathname: string; host: string };
}): boolean {
  if (!MUTATION_METHODS.has(request.method.toUpperCase())) {
    return false;
  }

  const { pathname } = request.nextUrl;
  const isProtectedApi =
    pathname.startsWith("/api/admin/") || pathname.startsWith("/api/public/");
  if (!isProtectedApi) {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase().trim();
  if (fetchSite === "cross-site") {
    return true;
  }

  const origin = request.headers.get("origin")?.trim();
  if (!origin) {
    return false;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim() ||
      request.nextUrl.host
    ).toLowerCase();

    return Boolean(expectedHost) && originHost !== expectedHost;
  } catch {
    return true;
  }
}
