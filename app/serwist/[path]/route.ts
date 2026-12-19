import { randomUUID } from "node:crypto";
import { createSerwistRoute } from "@serwist/turbopack";

// HTML references build-specific chunks, even when the public photos stay the same.
const shellRevision = randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "app/sw.ts",
  useNativeEsbuild: true,
  additionalPrecacheEntries: ["/", "/manifest.webmanifest", "/editor", "/guide", "/recipes", "/presets", "/changelog", "/offline"].map((url) => ({ url, revision: shellRevision })),
  maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
  globDirectory: process.cwd(),
  globPatterns: [
    "public/licenses/*.txt",
    ".next/static/**/*.{js,css,woff2,wasm}",
    "public/**/*.{ico,apng,png,avif,jpg,jpeg,svg,webp,json,webmanifest,woff2,wasm,js,wgsl}",
  ],
  globIgnores: [
    "**/test-results/**",
    "public/etch-sw.js",
    "**/*.{silvergrain,slvr,etch,etchlook,int,intaglio,cube,dng,cr2,cr3,nef,arw,raf,orf,rw2,zip,woff,ttf,otf}",
  ],
});
