import { SITE } from "@/config/site";

// Public address of the site for server routes (sitemap, robots.txt, llms.txt).
// Uses SITE_URL (e.g. https://www.example.com) when set, otherwise SITE.url, so
// the sitemap always lists the main domain. On a local dev server it uses the
// incoming request so links work on localhost.
export function siteOrigin(request: Request) {
  const fromEnv = process.env["SITE_URL"]?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) return SITE.url;
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}
