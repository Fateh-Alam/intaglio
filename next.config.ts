import { version } from "./package.json";
import { entries } from "./docs/journal.json";
import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";
import { BRAND, LEGACY_WEB_ORIGIN } from "./app/lib/brand";

// `ETCH_TARGET=desktop` builds a static export (`out/`) for the Tauri shell in
// `src-tauri/`. The web build is unchanged and still deploys to Cloudflare.
const isDesktop = process.env.ETCH_TARGET === "desktop";

// Ship only Mac notes in the app. Never expose private Journal drafts through the reader.
const macNotes = entries.filter(item => item.area === "Mac" && item.kind === "Release" && item.version);
const current = entries.find(item => item.id === "text-stickers-and-directors-mode");
const rendering = entries.find(item => item.id === "live-export-parity");
if (current && rendering && version === "1.0.0-rc.13" && !macNotes.some(item => item.version === version)) {
  macNotes.unshift({ ...current, version, details: [...current.details, rendering.summary, ...rendering.details] });
}

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  env: {
    NEXT_PUBLIC_MAC_NOTES: isDesktop ? JSON.stringify(macNotes.map(({ id, version, date, title, summary, details }) =>
      ({ id, version, date, title, summary, details }))) : "[]",
    NEXT_PUBLIC_ETCH_TARGET: isDesktop ? "desktop" : "web",
  },
  ...(isDesktop
    ? {
        output: "export" as const,
        // `editor/index.html` resolves the same way in every webview.
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        async redirects() {
          const host = (origin: string) => ({ type: "host" as const, value: "^" + new URL(origin).hostname.replaceAll(".", "\\.") + "$" });
          const oldHost = [host(LEGACY_WEB_ORIGIN)];
          const plainHttp = [host(BRAND.domain), { type: "header" as const, key: "x-forwarded-proto", value: "^http$" }];
          // OpenNext needs a literal root when there is no path segment to substitute.
          return [
            // Journal traffic always goes through the Silvergrain launch gate, even
            // when the old editor has a recovery query or a Worker has a preview URL.
            ...[oldHost, [{ type: "host" as const, value: "^.+\\.workers\\.dev$" }]].map(has => ({
              source: "/changelog", destination: BRAND.domain + "/changelog", has, permanent: false,
            })),
            ...[oldHost, plainHttp].map(has => ({ source: "/", destination: BRAND.domain + "/", has, permanent: true })),
            {
              // Assets and the recovery editor must stay on the old browser origin.
              source: "/:path((?!_next/|serwist/|.*\\.).+)",
              has: oldHost,
              missing: [{ type: "query", key: "recover", value: "^1$" }],
              destination: BRAND.domain + "/:path",
              permanent: true,
            },
            { source: "/:path(.+)", destination: BRAND.domain + "/:path", has: plainHttp, permanent: true },
          ];
        },
      }),
};

export default withSerwist(nextConfig);

// Cloudflare bindings for `next dev` only. Starting it for `next start` (tests)
// collides with any other checkout's local Workers runtime.
if (!isDesktop && process.env.NODE_ENV === "development") import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
