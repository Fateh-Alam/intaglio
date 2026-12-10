// The printing die has the same counters, clipped corner and punches as the flat stamp.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

const root = join(import.meta.dirname, "..");
const { mark } = JSON.parse(readFileSync(join(root, "app/components/brand/edgeprint.json"), "utf8"));
const edge = ["#2d2826", "#5e5048", "#a68c75", "#5e5651", "#9d968c", "#d2c7b6"]
  .map((color, i) => `<use href="#cut" x="${(6-i)*.25}" y="${(6-i)*.44}" fill="${color}"/>`).join("");
const die = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 9 98 86">
<defs>
  <path id="cut" fill-rule="evenodd" d="${mark}"/>
  <clipPath id="face"><path clip-rule="evenodd" d="${mark}"/></clipPath>
  <linearGradient id="metal" x1="0" y1="0" x2=".87" y2="1" gradientUnits="objectBoundingBox">
    <stop stop-color="#f6f1e8"/><stop offset=".16" stop-color="#c9c7c3"/><stop offset=".35" stop-color="#918e88"/><stop offset=".48" stop-color="#d7d4cd"/><stop offset=".65" stop-color="#f3ece0"/><stop offset=".83" stop-color="#a09e9b"/><stop offset="1" stop-color="#d6d8dc"/>
  </linearGradient>
  <pattern id="brush" width=".83" height=".83" patternUnits="userSpaceOnUse" patternTransform="rotate(-19)"><path d="M0 0h1" stroke="#342d28" stroke-width=".11" opacity=".48"/><path d="M0 .32h1" stroke="#fff" stroke-width=".09" opacity=".65"/></pattern>
  <linearGradient id="glint"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".46" stop-color="#fff6de" stop-opacity=".52"/><stop offset=".53" stop-color="#fff" stop-opacity=".88"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<style>@media(prefers-reduced-motion:no-preference){.glint{animation:burnish 2150ms cubic-bezier(.3,.12,.16,1) .16s both}}@keyframes burnish{0%{transform:translateX(-62px) skewX(-18deg)}100%{transform:translateX(154px) skewX(-18deg)}}</style>
${edge}<use href="#cut" fill="url(#metal)"/>
<g clip-path="url(#face)"><path d="M0 0h100v100H0z" fill="url(#brush)"/><rect class="glint" x="-38" y="-4" width="30" height="112" fill="url(#glint)"/></g>
<use href="#cut" fill="none" stroke="#f6eee0" stroke-opacity=".67" stroke-width=".23"/>
</svg>\n`;

for (const directory of ["public/brand", "prelaunch/public/opening"]) {
  const destination = join(root, directory);
  mkdirSync(destination, { recursive: true });
  writeFileSync(join(destination, "sg-plate.svg"), die);
}

// The gated poster and full application share one puzzle and one projection.
const opening = join(root, "prelaunch/public/opening");
copyFileSync(join(root, "app/components/brand/dark-slide.css"), join(opening, "dark-slide.css"));
copyFileSync(join(root, "public/first-light/seal.bin"), join(opening, "seal.bin"));
await build({ entryPoints: [join(root, "prelaunch/projector.ts")], outfile: join(opening, "projector.js"),
  bundle: true, minify: true, format: "esm", target: ["es2022"], legalComments: "none" });
