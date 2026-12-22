const apex = "selfmarketing.ai.kr";

// Only an existing, public GitHub Pages release may be served as the fallback.
// Keep the original URL and restore live Pages automatically when it responds.
export async function serve(request, env, origin = fetch) {
  const url = new URL(request.url);
  if (![apex, "www." + apex].includes(url.hostname)) return new Response(null, { status: 404 });
  if (url.pathname.startsWith("/.well-known/")) return origin(request);
  if (url.hostname !== apex || url.protocol !== "https:") {
    url.hostname = apex;
    url.protocol = "https:";
    return Response.redirect(url.href, 301);
  }
  // A more specific route owns /site-metrics/. Never answer API requests from static files.
  if (/^\/(?:site-metrics|api)(?:\/|$)/.test(url.pathname)) return new Response(null, {status: 503});
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, {status: 405});
  let response;
  try {
    response = await origin(request);
  } catch {
    // Origin transport failure.
  }
  if (response && response.status < 500) return response;
  // Never forward user data or a query string to the stored release.
  url.search = "";
  const file = await env.ASSETS.fetch(new Request(url, {method: request.method}));
  const headers = new Headers(file.headers);
  headers.set("X-Static-Fallback", "github-pages-" + env.PAGES_RUN);
  headers.set("Cache-Control", "no-cache");
  const location = headers.get("Location");
  if (location) {
    const target = new URL(location, url);
    if (target.origin !== url.origin) return new Response(null, {status:502});
    target.search = new URL(request.url).search;
    headers.set("Location", target.href);
  }
  return new Response(file.body, {status:file.status, headers});
}

export default {fetch: (request, env) => serve(request, env)};
