// Ship the service worker as a static asset on Cloudflare.
//
// app/serwist/[path]/route.ts builds sw.js by reading and globbing files on
// disk. That works during `next build`, which prerenders the result, but a
// Cloudflare Worker has no filesystem, so running the route there fails with
// HTTP 500 and offline support breaks. Static assets are served before the
// Worker runs, so copying the prerendered output into the asset directory
// makes Cloudflare serve it directly.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const source = path.join(".next", "server", "app", "serwist");
const nextOnly = process.argv.includes("--next");
const assets = nextOnly ? "public" : path.join(".open-next", "assets");
const target = path.join(assets, "serwist");
const files = ["sw.js", "sw.js.map"];

for (const file of files) {
  const body = path.join(source, `${file}.body`);
  if (!existsSync(body)) {
    console.error(`Missing prerendered ${body}. Run the Cloudflare build first.`);
    process.exit(1);
  }
}

// The root URL is served by static hosting even if a Cloudflare builder
// runs the normal Next build rather than our outer deployment script.
const worker = readFileSync(path.join(source, "sw.js.body"), "utf8");
if (!worker.includes("/editor") || !worker.includes(".wasm")) {
  throw new Error("The offline worker is missing the editor or its codecs.");
}
writeFileSync(path.join(assets, "etch-sw.js"), worker.replace("sourceMappingURL=sw.js.map", "sourceMappingURL=etch-sw.js.map"));
copyFileSync(path.join(source, "sw.js.map.body"), path.join(assets, "etch-sw.js.map"));
if (!nextOnly) {
  // Existing installations still check the original URL for updates.
  mkdirSync(target, { recursive: true });
  for (const file of files) copyFileSync(path.join(source, file + ".body"), path.join(target, file));
}
