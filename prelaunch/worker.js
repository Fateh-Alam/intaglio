import poster from "./index.html";
import installedWorker from "./installed-worker.txt";

const origin = "https://silvergrain.fatehalam.com";
const fresh = { "Cache-Control": "no-store" };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    // The Mac editor needs the shelf during prelaunch. Only the JSON endpoint
    // uses the service binding. Page requests continue to the launch poster.
    if (url.origin === origin && pathname === "/api/editions" &&
        ["GET", "POST", "DELETE", "OPTIONS"].includes(request.method)) {
      return env.SITE.fetch(request);
    }
    const head = request.method === "HEAD";
    if (!head && request.method !== "GET") {
      return new Response(null, { status: 405, headers: { ...fresh, Allow: "GET, HEAD" } });
    }
    const canonicalHost = url.hostname === new URL(origin).hostname;
    if (canonicalHost && url.protocol === "http:") {
      url.protocol = "https:";
      return new Response(null, { status: 307, headers: { ...fresh, Location: url.href } });
    }
    if (pathname === "/") {
      return new Response(head ? null : poster, {
        headers: { ...fresh, "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" }
      });
    }
    if (pathname.startsWith("/opening/")) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    if (pathname === "/etch-sw.js" || pathname === "/serwist/sw.js") {
      return new Response(head ? null : installedWorker, {
        headers: { ...fresh, "Content-Type": "application/javascript", "Service-Worker-Allowed": "/" }
      });
    }
    if (pathname === "/robots.txt") {
      return new Response(head ? null : "User-agent: *\nAllow: /\n", {
        headers: { ...fresh, "Content-Type": "text/plain; charset=utf-8" }
      });
    }
    // A tab already editing a photograph may still need a codec or lazy chunk to save it.
    const dest = request.headers.get("Sec-Fetch-Dest");
    if (canonicalHost && dest && dest !== "document" && dest !== "iframe" &&
        (pathname.startsWith("/_next/static/") || pathname.startsWith("/libraw/"))) {
      return fetch(request);
    }
    return new Response(null, { status: 302, headers: { ...fresh, Location: "/" } });
  }
};
