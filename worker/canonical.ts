/**
 * Sends requests on old or alternate hostnames (www, workers.dev) to the canonical one,
 * keeping the path and query. Returns null when the request is already on the right host
 * or no canonical host is configured (local dev).
 */
export function canonicalRedirect(url: string, appHost: string | undefined): Response | null {
  if (!appHost) return null;
  const u = new URL(url);
  if (u.hostname === appHost) return null;
  u.hostname = appHost;
  u.protocol = "https:";
  u.port = "";
  return Response.redirect(u.toString(), 301);
}
