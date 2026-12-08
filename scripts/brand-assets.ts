/**
 * Regenerates Silvergrain's icons from the same grain maths as the in-app mark.
 *
 *   node scripts/brand-assets.ts            # logo.svg, favicons, PWA icons
 *   node scripts/brand-assets.ts --mac      # also writes src-tauri/icon-source.png (1024px)
 *
 * Rasterizes through headless Chromium (Playwright), already a dev dependency.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { markGrains } from "../app/components/brand/markGrains.ts";

const root = join(import.meta.dirname, "..");
const GRAPHITE = "#0b0b0c";
const SILVER = "#d6d8dc";
const SELENIUM = "#c08a6b";

function tile(size: number, detailed: boolean): string {
  const grains = detailed ? markGrains(520) : markGrains(34, 11);
  const radius = size * 0.34;
  const centre = size / 2;
  const corner = size * 0.225;
  const ring = detailed ? size * 0.006 : size * 0.028;
  const dots = grains.map((g) => `<circle cx="${(centre + g.x * radius).toFixed(2)}" cy="${(centre + g.y * radius).toFixed(2)}" r="${(g.r * radius).toFixed(2)}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><radialGradient id="g" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#1d1d20"/><stop offset="1" stop-color="${GRAPHITE}"/></radialGradient></defs>
  <rect width="${size}" height="${size}" rx="${corner}" fill="url(#g)"/>
  <circle cx="${centre}" cy="${centre}" r="${radius * 0.985}" fill="none" stroke="${SELENIUM}" stroke-opacity="0.55" stroke-width="${ring}"/>
  <g fill="${SILVER}">${dots}</g>
</svg>`;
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
  const mac = process.argv.includes("--mac");
  writeFileSync(join(root, "public/logo.svg"), tile(512, true));
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const raster = async (svg: string, size: number, path: string) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator("svg").screenshot({ path: join(root, path), omitBackground: true });
  };
  await raster(tile(16, false), 16, "public/favicon-16x16.png");
  await raster(tile(32, false), 32, "public/favicon-32x32.png");
  await raster(tile(180, true), 180, "public/apple-touch-icon.png");
  await raster(tile(192, true), 192, "public/android-chrome-192x192.png");
  await raster(tile(512, true), 512, "public/android-chrome-512x512.png");
  await raster(tile(512, true), 512, "public/logo.png");
  writeFileSync(join(root, "app/favicon.ico"), ico([16, 32].map((size) => readFileSync(join(root, `public/favicon-${size}x${size}.png`)))));
  if (mac) await raster(tile(1024, true), 1024, "src-tauri/icon-source.png");
  await browser.close();
  console.log(`Wrote logo.svg, favicon.ico and ${mac ? 7 : 6} PNG icons.`);
}

await main();
