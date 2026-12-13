// Local-only, opt-in checks. See docs/CAMERA_CHECKS.md. The test page has no
// web server and Playwright intercepts every request, including the worker.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const inputs = process.argv.slice(2).map((file) => resolve(file));
assert(process.platform === "darwin" && inputs.length, "On a Mac supply RAW files or HEIC/JPEG depth originals.");
const folder = mkdtempSync(join(tmpdir(), "sg-camera-"));
const reference = join(folder, "camera-reference");
const packet = join(folder, "output.bin");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const settings = [
  ["asShot", 0, 0, 0],
  ["reopen", 0, 0, 0],
  ["custom", 4200, 5, 0],
  ["recover", 4200, 5, 2],
  ["clip", 4200, 5, 4],
];

// Shared by Node and Chromium. Include dark regions and clipped pixels in the
// means. The normalized grid allows small differences in active sensor crop.
async function summarize(width, height, pixels, metadata, development) {
  if (Math.min(width, height) < 512 || pixels.length !== width * height * 3) throw Error("Incomplete RAW output");
  const cells = 24;
  const grid = new Float64Array(cells ** 2);
  const counts = new Uint32Array(grid.length);
  const mean = [0, 0, 0];
  let clipped = 0, lowBits = 0;
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.floor(y * cells / height) * cells;
    for (let x = 0; x < width; x++, i += 3) {
      const cell = row + Math.floor(x * cells / width);
      for (let c = 0; c < 3; c++) {
        const value = pixels[i + c];
        mean[c] += value;
        if (value === 65535) clipped++;
        if (value % 257 !== 0) lowBits++;
      }
      grid[cell] += pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
      counts[cell]++;
    }
  }
  if (lowBits === 0) throw Error("8-bit proxy in the 16-bit pipeline");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", pixels));
  return {
    width, height, metadata, development, clipped,
    sha: Array.from(digest, (v) => v.toString(16).padStart(2, "0")).join(""),
    rgb: mean.map((c) => +(c / (width * height * 65535)).toFixed(6)),
    grid: Array.from(grid, (v, i) => Math.log1p(v / counts[i])),
  };
}

async function apple(file, temperature, tint, options) {
  execFileSync(reference, [file, packet, String(temperature), String(tint), String(options)]);
  const bytes = readFileSync(packet);
  const size = bytes.readUInt32LE();
  const { width, height, metadata, ...development } = JSON.parse(bytes.toString("utf8", 4, 4 + size));
  const offset = 4 + size + size % 2;
  const pixels = new Uint16Array(bytes.buffer, bytes.byteOffset + offset, (bytes.length - offset) / 2);
  return summarize(width, height, pixels, metadata, development);
}

async function browserCheck(browser, file, source) {
  const page = await browser.newPage({ serviceWorkers: "block" });
  page.on("pageerror", (error) => console.error(error.message));
  await page.route("**/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ body: "<!doctype html>", contentType: "text/html" });
    if (path === "/input") return route.fulfill({ path: file, contentType: "application/octet-stream" });
    if (/^\/libraw\/(index\.js|libraw\.js|worker\.js|libraw\.wasm)$/.test(path)) {
      return route.fulfill({ path: join("public", path), contentType: path.endsWith("wasm") ? "application/wasm" : "text/javascript" });
    }
    return route.abort();
  });
  try {
    await page.goto("https://camera.test/");
    await page.addScriptTag({ content: source + "\nglobalThis.summarize = " + summarize.toString() });
    const results = {};
    for (const [name, temperature, tint, options] of [...settings, ["legacy", 4200, 5, 0]]) {
      results[name] = await page.evaluate(async ({ name, temperature, tint, options, filename }) => {
        const file = new File([await (await fetch("/input")).arrayBuffer()], filename);
        const state = { ...globalThis.camera.DEFAULT_RAW_DEVELOP_STATE };
        if (temperature) Object.assign(state, { whiteBalance: "custom", temperature, tint });
        if (name === "legacy") state.decoder = { name: "libraw", version: "libraw-wasm-1.6.0", cameraSupported: true };
        state.highlightMode = options === 2 ? "reconstruct" : options === 4 ? "clip" : "blend";
        const { width, height, pixels16, metadata, rawDevelop, preview } = await globalThis.camera.decodeRawFile(file, state);
        if (!preview.size || rawDevelop.decoder.name !== "libraw") throw Error("LibRaw preview unavailable");
        return globalThis.summarize(width, height, pixels16, metadata, {
          version: rawDevelop.decoder.version, orientation: rawDevelop.orientation,
        });
      }, { name, temperature, tint, options, filename: basename(file) });
    }
    return results;
  } finally {
    await page.close();
  }
}

function describeResults(results) {
  const { asShot, reopen, custom, recover, clip } = results;
  assert.deepEqual(asShot, reopen, "Reopening the same original produced different pixels or metadata");
  assert.notEqual(asShot.sha, custom.sha, "Custom white balance had no effect");
  for (const item of Object.values(results)) {
    assert.equal(item.width, asShot.width);
    assert.equal(item.height, asShot.height);
    assert.deepEqual(item.metadata, asShot.metadata);
  }
  const { width, height, metadata, development } = asShot;
  return {
    width, height, metadata, development, repeat: "exact", asShotRgb: asShot.rgb, customRgb: custom.rgb,
    legacyRgb: results.legacy?.rgb, recoveryChanged: recover.sha !== clip.sha,
    recoverClipped: recover.clipped, clipClipped: clip.clipped,
  };
}

function correlation(a, b) {
  const center = (g) => {
    const m = g.reduce((sum, x) => sum + x, 0) / g.length;
    return g.map((x) => x - m);
  };
  const x = center(a), y = center(b);
  const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  return +(dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y))).toFixed(5);
}

let browser;
try {
  execFileSync("clang", [
    "-O2", "-fobjc-arc", "-fblocks", ...["AVFoundation", "CoreVideo", "CoreImage", "Foundation", "CoreGraphics", "ImageIO", "Metal"].flatMap((f) => ["-framework", f]),
    "scripts/camera-reference.m", "src-tauri/src/raw_develop.m", "-o", reference,
  ]);
  for (const file of inputs) {
    const input = basename(file);
    const digest = sha(readFileSync(file));
    console.error("Checking " + input);
    if (/\.(heic|heif|jpe?g)$/i.test(file)) {
      const depth = () => {
        execFileSync(reference, [file, packet], { stdio: "inherit" });
        return readFileSync(packet);
      };
      const map = depth();
      assert.equal(sha(map), sha(depth()));
      console.log(JSON.stringify({ input, digest, width: map.readUInt32LE(), height: map.readUInt32LE(4), repeat: "exact" }));
      continue;
    }
    const native = {};
    for (const [name, temperature, tint, options] of settings) native[name] = await apple(file, temperature, tint, options);
    const { outputFiles } = await build({
      stdin: {
        contents: 'export { decodeRawFile } from "./app/lib/rawDecoder"; export { DEFAULT_RAW_DEVELOP_STATE } from "./app/types/document";',
        resolveDir: process.cwd(),
      },
      bundle: true, write: false, platform: "browser", format: "iife", globalName: "camera",
    });
    browser ??= await chromium.launch();
    const fallback = await browserCheck(browser, file, outputFiles[0].text);
    const a = describeResults(native), b = describeResults(fallback);
    const lumaCorrelation = correlation(native.asShot.grid, fallback.asShot.grid);
    console.log(JSON.stringify({ input, digest, apple: a, libraw: b, lumaCorrelation }));
    assert.equal(a.development.orientation, b.development.orientation);
    assert.equal(a.metadata.capturedAt, b.metadata.capturedAt);
    for (const key of ["iso", "shutterSeconds", "aperture", "focalLengthMm"]) {
      assert(Math.abs(a.metadata[key] - b.metadata[key]) < 0.001, "Metadata mismatch for " + key);
    }
    assert.equal(Math.sign(a.width - a.height), Math.sign(b.width - b.height));
    assert(lumaCorrelation > 0.8, "The two developments have substantial differences in spatial structure");
  }
} finally {
  await browser?.close();
  for (const file of [packet, reference]) if (existsSync(file)) unlinkSync(file);
  rmdirSync(folder);
}
