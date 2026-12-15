/**
 * Resolves the canonical public origin for links in emails and callbacks.
 */
export function resolveAppBaseUrl(request?: Request): string {
  if (request) {
    const origin = request.headers.get("origin");
    if (origin && !origin.includes("undefined")) {
      return origin.replace(/\/+$/, "");
    }
    const host = request.headers.get("host");
    if (host) {
      const proto =
        request.headers.get("x-forwarded-proto") ||
        (host.includes("localhost") || host.startsWith("127.") ? "http" : "https");
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }

  return (process.env.NEXT_PUBLIC_APP_URL || "https://aws-sbg-ljiet.vercel.app").replace(/\/+$/, "");
}
