// Measure the real browser fallback in isolation. The only routes serve
// local code, markup and the installed JPEG codec. No running server needed.
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import { mkdtemp, open, readFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const root = process.env.SG_EXPORT_FIXTURES;
const mp = Number(process.argv[2]);
const singleOnly = mp === 100 || process.argv.includes("--single");
if (!root || ![24, 100].includes(mp)) throw Error("Set SG_EXPORT_FIXTURES and choose 24 or 100.");
const [width, height] = mp === 24 ? [6000, 4000] : [10000, 10000];
const output = await mkdtemp(join(root, "webgl-" + mp + "-"));
const require = createRequire(import.meta.url);
const sharp = require(require.resolve("sharp", { paths: [require.resolve("next")] }));
sharp.concurrency(1);
sharp.cache(false);

const { outputFiles } = await build({
  stdin: {
    contents: `
      import { ExportEngine } from "./app/editor/render/ExportEngine";
      import { DEFAULT_SETTINGS } from "./app/editor/pageTypes";
      import { loadImageTexture } from "./app/editor/render/sourceTexture";

      const settings = { ...DEFAULT_SETTINGS, brightness: 0.35, contrast: 0.12,
        vibrance: 0.21, filmEmulation: "kodak_portra_400", filmEmulationStrength: 0.5 };
      window.runExport = async ({ index, width, height }) => {
        const file = document.querySelector("input").files[index];
        const url = URL.createObjectURL(file);
        const start = performance.now();
        const engine = new ExportEngine();
        const texture = await loadImageTexture(url);
        const loaded = performance.now();
        try {
          if (texture.image.width !== width || texture.image.height !== height)
            throw Error("Unexpected source dimensions");
          let backend;
          const result = await engine.exportImage(texture, settings, {
            width, height, format: "image/jpeg", quality: 0.95, profile: "srgb",
            onRenderer: name => { backend = name; console.info("Rendering", file.name, name); }
          });
          const encoded = performance.now();
          if (backend !== "webgl" || navigator.gpu || result.type !== "image/jpeg")
            throw Error("Unexpected renderer or format");
          const gl = engine.renderer.getContext();
          const ext = gl.getExtension("WEBGL_debug_renderer_info");
          const gpu = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
          const maxSide = gl.getParameter(gl.MAX_TEXTURE_SIZE);
          if (gl.isContextLost() || maxSide < Math.max(width, height) || /SwiftShader/i.test(gpu))
            throw Error("Hardware WebGL unavailable at this size");
          const link = document.createElement("a");
          link.href = URL.createObjectURL(result);
          link.download = "export.jpg";
          link.click();
          return { source: file.name, msToLoad: loaded - start, msToBlob: encoded - start,
            bytes: result.size, backend, gpu, maxSide, url: link.href };
        } finally {
          texture.dispose();
          engine.dispose();
          URL.revokeObjectURL(url);
        }
      };
    `,
    resolveDir: process.cwd(),
  },
  format: "esm", bundle: true, write: false, platform: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
});

// The 100 MP case is a single-file macOS check. Avoid repeated high-memory
// WASM encodes on small machines. Close this browser if pressure rises.
function headroom() {
  const free = execFileSync("/usr/bin/memory_pressure", ["-Q"], { encoding: "utf8" });
  const swap = execFileSync("/usr/sbin/sysctl", ["-n", "vm.swapusage"], { encoding: "utf8" });
  return {
    percent: Number(free.match(/(\d+)%/)?.[1]),
    swapMB: Number(swap.match(/used = ([\d.]+)M/)?.[1]),
  };
}
const initial = process.platform === "darwin" ? headroom() : null;
if (mp === 100 && !initial) throw Error("The single 100 MP check requires macOS memory monitoring.");
if (initial && !(initial.percent > 45 && initial.swapMB < 3000))
  throw Error("Insufficient memory headroom. Retry after other jobs finish.");
const browser = await chromium.launch({ args: ["--use-angle=metal"] });
const monitor = initial && setInterval(() => {
  const now = headroom();
  if (!(now.percent >= 25 && now.swapMB < initial.swapMB + 768)) {
    console.error("Stopping WebGL benchmark due to memory pressure", now);
    clearInterval(monitor);
    void browser.close();
  }
}, 1000);
try {
  console.log({ browser: browser.version(), mp, output, singleOnly, initial });
  const page = await browser.newPage({ acceptDownloads: true });
  page.on("console", msg => console.log(msg.type(), msg.text().slice(0, 240)));
  page.on("pageerror", err => console.error(err.message.slice(0, 240)));
  page.on("crash", () => console.error("Browser page crashed"));
  await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  await page.route("**/*", route => {
    const pathname = new URL(route.request().url()).pathname;
    console.info("Loading", pathname);
    if (pathname === "/") return route.fulfill({ contentType: "text/html",
      body: '<!doctype html><input type="file" multiple><script type="module" src="/check.js"></script>' });
    if (pathname === "/check.js") return route.fulfill({ contentType: "text/javascript", body: outputFiles[0].text });
    if (pathname === "/mozjpeg_enc.wasm") return route.fulfill({ contentType: "application/wasm",
      path: "node_modules/@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm" });
    console.error("Unexpected request", pathname);
    return route.abort();
  });
  await page.goto("http://127.0.0.1:38002/", { timeout: 10000 });
  await page.waitForFunction(() => typeof window.runExport === "function", null, { timeout: 5000 });
  await page.locator("input").setInputFiles((singleOnly ? ["a"] : ["a", "b"]).map(key => join(root, "demo-" + mp + "-" + key + ".jpg")));

  async function run(index, label) {
    const destination = join(output, label + ".jpg");
    const pending = page.waitForEvent("download", { timeout: 120000 });
    void pending.catch(() => {});
    const start = performance.now();
    const { url, ...result } = await page.evaluate(options => window.runExport(options), { index, width, height });
    const download = await pending;
    await download.saveAs(destination);
    const file = await open(destination, "r+");
    await file.sync();
    await file.close();
    const msToDisk = performance.now() - start;
    await page.evaluate(href => URL.revokeObjectURL(href), url);
    await download.delete();
    console.log(JSON.stringify({ label, msToDisk, ...result }));
    return { destination, bytes: result.bytes };
  }

  const single = await run(0, "first");
  const files = [single];
  if (!singleOnly) {
    const start = performance.now();
    files.push(await run(0, "batch-a"), await run(1, "batch-b"));
    console.log(JSON.stringify({ batchMs: performance.now() - start }));
  }
  for (const { destination, bytes } of files) {
    const data = await readFile(destination);
    const meta = await sharp(data).metadata();
    assert.equal(data.length, bytes);
    assert.equal(data.readUInt16BE(data.length - 2), 0xffd9);
    assert.deepEqual([meta.format, meta.width, meta.height], ["jpeg", width, height]);
    assert.equal(meta.chromaSubsampling, "4:4:4");
    assert.equal(meta.isProgressive, false);
    const dri = data.indexOf(Buffer.from([255, 221, 0, 4]));
    assert(dri > 0, "Missing JPEG restart interval");
    const interval = data.readUInt16BE(dri + 4);
    const mcuCount = Math.ceil(width / 8) * Math.ceil(height / 8);
    const scan = data.indexOf(Buffer.from([255, 218]), dri + 6);
    assert(scan > dri && interval > 0);
    let restarts = 0;
    for (let i = scan + 14; i < data.length - 1; i++) {
      if (data[i] !== 255 || data[i + 1] < 208 || data[i + 1] > 215) continue;
      assert.equal(data[i + 1], 208 + restarts % 8);
      restarts++;
    }
    assert.equal(restarts, Math.ceil(mcuCount / interval) - 1);
    await sharp(data, { failOn: "warning" }).resize(128).raw().toBuffer();
    console.log({ width, height, interval, restarts, chroma: meta.chromaSubsampling });
  }
  if (!singleOnly) {
    assert((await readFile(single.destination)).equals(await readFile(files[1].destination)));
    assert(!(await readFile(single.destination)).equals(await readFile(files[2].destination)));
  }
  console.log("Validated", files.length, "JPEG output(s).");
} finally {
  if (monitor) clearInterval(monitor);
  await browser.close();
}
