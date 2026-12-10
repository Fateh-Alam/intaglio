/** Regenerate Silvergrain artwork from the Edgeprint master outlines.
 *  node scripts/brand-assets.ts [--mac]
 *  --mac also refreshes the artwork used by the native app bundle.
 */
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import shapes from "../app/components/brand/edgeprint.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const graphite = "#0b0b0c", silver = "#d6d8dc", gelatin = "#efe8dc", carrier = "#1c1c1e";
const mark = `<path fill-rule="evenodd" d="${shapes.mark}"/>`;
const word = `<path fill-rule="evenodd" d="${shapes.letters.map(letter => letter.path).join("")}"/>`;

function svg(width: number, height: number, view: string, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${view}">${body}</svg>`;
}

function tile(size: number, scale: number, desktop = false) {
  const margin = (100 - 100 * scale) / 2;
  const corner = desktop ? 19 : size <= 32 ? 12 : 0;
  const field = desktop ? `<rect x="5" y="5" width="90" height="90" rx="${corner}"` : `<rect width="100" height="100" rx="${corner}"`;
  const cut = size <= 16 ? `<path transform="scale(6.25)" fill-rule="evenodd" d="${shapes.smallMark}"/>` : mark;
  return svg(size, size, "0 0 100 100", `${field} fill="${graphite}"/>
    <g fill="${silver}" transform="translate(${margin} ${margin}) scale(${scale})">${cut}</g>`);
}

function documentIcon() {
  return svg(512, 512, "0 0 100 100", `<path d="M19 5H65L82 22V95H19Z" fill="${gelatin}"/>
    <path d="M65 5V22H82" fill="#b6b2ab"/><g fill="${graphite}" transform="translate(24 23) scale(.52)">${mark}</g>
    <path d="M29 79H71M29 84H55" stroke="${graphite}" stroke-width="1.25"/>`);
}

function shareCard() {
  const photo = readFileSync(join(root, "public/landing/frame-original.jpg")).toString("base64");
  const punches = Array.from({ length: 14 }, (_, i) =>
    `<path d="M773 ${49 + 37 * i}h10v15h-10z M1154 ${49 + 37 * i}h10v15h-10z"/>`).join("");
  return svg(1200, 630, "0 0 1200 630", `<rect width="1200" height="630" fill="${graphite}"/>
    <g transform="translate(51 50) scale(.83)" fill="${silver}">${mark}</g>
    <svg x="52" y="229" width="661" height="135" viewBox="0 0 ${shapes.width} ${shapes.height}" fill="${silver}">${word}</svg>
    <text x="52" y="438" fill="${gelatin}" font-family="system-ui,sans-serif" font-size="38">The precision darkroom.</text>
    <path d="M52 558H711" stroke="#c08a6b"/><text x="52" y="593" fill="${gelatin}" font-family="monospace" font-size="18">silvergrain.fatehalam.com</text>
    <rect x="760" y="32" width="416" height="566" fill="${carrier}"/>
    <image x="793" y="64" width="350" height="473" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${photo}"/>
    <g fill="${graphite}">${punches}</g><g fill="${gelatin}" font-family="monospace" font-size="14"><text x="793" y="566">00 / ORIGINAL</text><text x="1143" y="566" text-anchor="end">4 × 5</text></g>`);
}

/** An ICO file whose images are PNGs (supported by every current browser). */
function ico(images: Buffer[]): Buffer {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((png, i) => {
    const size = png.readUInt32BE(16);
    const entry = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entry); header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images]);
}

async function main() {
  writeFileSync(join(root, "public/logo.svg"), tile(512, .88));
  const fileIcon = documentIcon();
  for (const name of ["archive-file", "vault-file"]) writeFileSync(join(root, `public/${name}.svg`), fileIcon);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1024 }, deviceScaleFactor: 1 });
    async function raster(art: string, path: string) {
      await page.setContent(`<body style="margin:0;background:transparent">${art}</body>`);
      await page.locator("svg").first().screenshot({ path: join(root, path), omitBackground: true });
    }
    for (const size of [16, 32]) await raster(tile(size, 1), `public/favicon-${size}x${size}.png`);
    writeFileSync(join(root, "app/favicon.ico"), ico([16, 32].map(size => readFileSync(join(root, `public/favicon-${size}x${size}.png`)))));
    await raster(tile(180, .81), "public/apple-touch-icon.png");
    await raster(tile(192, .81), "public/android-chrome-192x192.png");
    await raster(tile(512, .68), "public/android-chrome-512x512.png");
    await raster(tile(512, .88), "public/logo.png");
    await raster(shareCard(), "public/og-image.png");
    if (process.argv.includes("--mac")) {
      const source = "src-tauri/icon-source.png";
      await raster(tile(1024, .73, true), source);
      const scratch = mkdtempSync(join(tmpdir(), "edgeprint-icons-"));
      try {
        execFileSync(process.execPath, [join(root, "node_modules/@tauri-apps/cli/tauri.js"), "icon", join(root, source), "-o", scratch]);
        const destination = join(root, "src-tauri/icons");
        for (const name of readdirSync(destination)) {
          if (/\.(png|icns|ico)$/.test(name)) copyFileSync(join(scratch, name), join(destination, name));
        }
      } finally {
        rmSync(scratch, { recursive: true, force: true });
      }
    }
  } finally {
    await browser.close();
  }
}

await main();
