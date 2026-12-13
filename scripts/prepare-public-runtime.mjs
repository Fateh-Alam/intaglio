import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const projectRoot = process.cwd();
const publicDir = path.join(projectRoot, "public");
// Both GPU backends consume the same neighbourhood filter and transfer code.
await mkdir(path.join(publicDir, "engine"), { recursive: true });
for (const name of ["display.wgsl","detail.wgsl","develop.wgsl","mips.wgsl","film.wgsl","post.wgsl","creative.generated.wgsl","creative_vertex.wgsl"]) {
  await copyFile(path.join(projectRoot, "crates", "etch-core", "src", name), path.join(publicDir, "engine", name));
}
// A standalone module works with static Mac bundles, the service worker
// and regular web deployments, without relying on a Next worker bootstrap.
await build({entryPoints:["app/lib/photoTools.worker.ts"],bundle:true,platform:"browser",format:"esm",target:"es2022",
  outfile:path.join(publicDir,"engine","photo-worker.js"),minify:true});
const rawPublicDir = path.join(publicDir, "libraw");
await mkdir(rawPublicDir, { recursive: true });
for (const filename of ["index.js", "worker.js", "libraw.js", "libraw.wasm"]) await copyFile(path.join(projectRoot, "node_modules", "libraw-wasm", "dist", filename), path.join(rawPublicDir, filename));

console.log("Prepared Intaglio RAW browser runtime.");
