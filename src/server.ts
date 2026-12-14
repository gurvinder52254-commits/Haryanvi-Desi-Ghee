import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { SITE } from "./config/site";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function permanentRedirect(target: string): Response {
  const safeTarget = escapeHtmlAttr(target);
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>301 Moved Permanently</title><p>Moved permanently to <a href="${safeTarget}">${safeTarget}</a>.</p>`,
    {
      status: 301,
      headers: {
        location: target,
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=3600",
      },
    },
  );
}

// Old hosts (e.g. onrender.com, www) and trailing-slash URLs get a 301 permanent
// redirect to the canonical domain/path so search engines index only clean URLs.
function redirectToCanonical(request: Request): Response | null {
  const rawHost = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
    .split(",")[0]!
    .trim()
    .toLowerCase();
  const host = rawHost.replace(/:\d+$/, "");
  const isLegacyHost = SITE.redirectHosts.includes(host);
  const url = new URL(request.url);
  const hasTrailingSlash =
    (request.method === "GET" || request.method === "HEAD") &&
    url.pathname.length > 1 &&
    url.pathname.endsWith("/") &&
    !url.pathname.startsWith("/assets/");

  if (!isLegacyHost && !hasTrailingSlash) return null;

  const cleanPath = hasTrailingSlash ? url.pathname.replace(/\/+$/, "") || "/" : url.pathname;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(host);
  const origin = isLegacyHost || !isLocal ? SITE.url : `${url.protocol}//${rawHost}`;
  return permanentRedirect(`${origin}${cleanPath}${url.search}`);
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const redirect = redirectToCanonical(request);
    if (redirect) return redirect;
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
