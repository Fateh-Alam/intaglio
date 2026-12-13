// Reproduce the 2× WebGL halation export against the bundled photo only.
// Run from the project root. Add --save to keep a verified JPEG in a fresh
// temporary directory. No Next server, user project or network is needed.
import assert from "node:assert/strict";
import { mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium } from "@playwright/test";

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import * as THREE from "three";
      import { ExportEngine } from "./app/editor/render/ExportEngine";
      import { IntaglioRenderer } from "./app/editor/render/IntaglioRenderer";
      import { loadImageTexture } from "./app/editor/render/sourceTexture";
      import { DEFAULT_SETTINGS } from "./app/editor/pageTypes";

      const fullWidth = 4000, fullHeight = 5000;
      const settings = { ...DEFAULT_SETTINGS,
        halation: 0.4, halationRadius: 1.55, halationThreshold: 0.65 };
      const wheel = { x: 2216, y: 2472, width: 1088, height: 1024 };
      // The original 1816 px core had 116 px of padding on every side.
      // Cover both sides of all four edges and the current JPEG band joins.
      const regions = {
        wheel,
        left: { x: 1752, y: 1816, width: 128, height: 1816, vertical: true },
        right: { x: 3568, y: 1816, width: 128, height: 1816, vertical: true },
        top: { x: 1816, y: 1752, width: 1816, height: 128 },
        bottom: { x: 1816, y: 3568, width: 1816, height: 128 },
      };

      function measure(actual, expected, region) {
        const { width, height, vertical } = region;
        let total = 0, red = 0, samples = 0;
        const histogram = new Uint32Array(256);
        for (let i = 0; i < actual.length; i += 4) {
          red += actual[i] - expected[i];
          for (let k = i; k < i + 3; k++) {
            const error = Math.abs(actual[k] - expected[k]);
            total += error;
            histogram[error]++;
            samples++;
          }
        }
        let p99 = 0, count = histogram[0];
        while (count < samples * 0.99) count += histogram[++p99];

        // Subtract the reference gradient so a real edge, e.g. a wheel
        // spoke or the body line, does not count as a tile discontinuity.
        const stride = vertical ? 4 : 4 * width;
        const length = vertical ? height : width;
        const cuts = region === wheel
          ? Array.from({ length: height }, (_, y) => y).filter(y => y && (region.y + y) % 256 === 0)
          : [64];
        const steps = cuts.map(cut => {
          let sum = 0;
          for (let j = 0; j < length; j++) {
            const p = 4 * (vertical ? j * width + cut : cut * width + j);
            for (let k = p; k < p + 3; k++) {
              sum += Math.abs((actual[k] - actual[k - stride]) - (expected[k] - expected[k - stride]));
            }
          }
          return sum / (length * 3);
        });
        return {
          pixels: width * height, mae: total / samples, p99,
          redBias: red / (width * height), worstJoin: Math.max(...steps),
        };
      }

      window.checkFirebird = async () => {
        const sourceTexture = await loadImageTexture("/demo.jpg");
        if (sourceTexture.image.width !== 2000 || sourceTexture.image.height !== 2500)
          throw Error("Expected the 2000 × 2500 bundled Firebird demo.");
        const engine = new ExportEngine();
        let result, backend;
        try {
          result = await engine.exportImage(sourceTexture, settings, {
            format: "image/jpeg", quality: 0.95, profile: "srgb", scale: 2,
            onRenderer(value) { backend = value; },
          });
        } finally { engine.dispose(); }
        if (backend !== "webgl" || navigator.gpu || result.type !== "image/jpeg")
          throw Error("Expected a WebGL JPEG export.");
        const photo = await createImageBitmap(result);
        if (photo.width !== fullWidth || photo.height !== fullHeight) throw Error("Unexpected JPEG dimensions.");

        // Draw padded reference windows independently, using full-photo UVs
        // and the same scale as the export. Never build a 20 MP preview.
        const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const gl = renderer.getContext();
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        const gpu = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const read = (source, x, y, { width, height }) => {
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(source, x, y, width, height, 0, 0, width, height);
          return ctx.getImageData(0, 0, width, height).data;
        };
        const reference = (region, edit, originalTile = false) => {
          const width = originalTile ? 2048 : region.width + 288;
          const height = originalTile ? 2048 : region.height + 288;
          const offsetX = originalTile ? 1700 : region.x - 144;
          const offsetY = originalTile ? 1700 : region.y - 144;
          renderer.setSize(width, height, false);
          const preview = new IntaglioRenderer();
          try {
            preview.render({ renderer, sourceTexture, settings: edit, width, height, target: null,
              tile: { fullWidth, fullHeight, offsetX, offsetY, width, height } });
            if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error("WebGL preview failed.");
            return read(renderer.domElement, region.x - offsetX, region.y - offsetY, region);
          } finally { preview.dispose(); }
        };

        const measurements = {};
        let effectChange = 0;
        try {
          for (const [name, region] of Object.entries(regions)) {
            const expected = reference(region, settings);
            measurements[name] = measure(read(photo, region.x, region.y, region), expected, region);
            // A fresh 2048² tile exercises the old 256² target-size collision
            // even when JPEG streaming has changed the export tile geometry.
            if (region === wheel)
              measurements.square = measure(reference(region, settings, true), expected, region);
            if (name === "top")
              effectChange = measure(reference(region, { ...settings, halation: 0 }), expected, region).mae;
          }
        } finally {
          photo.close();
          sourceTexture.dispose();
          renderer.dispose();
          renderer.forceContextLoss();
        }
        window.saveFirebird = () => {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(result);
          link.download = "firebird-2x.jpeg";
          link.click();
        };
        return { backend, gpu, bytes: result.size, effectChange, measurements };
      };
    `,
  },
  bundle: true, platform: "browser", format: "esm", write: false,
  define: { "process.env.NODE_ENV": '"production"' },
});

const browser = await chromium.launch({ args: ["--use-angle=metal"] });
try {
  const page = await browser.newPage({ acceptDownloads: true });
  page.on("pageerror", error => console.error(error.message));
  page.on("console", event => { if (event.type() === "error") console.error(event.text()); });
  await page.addInitScript(() => Object.defineProperty(navigator, "gpu", { value: undefined }));
  await page.route("**/*", route => {
    switch (new URL(route.request().url()).pathname) {
      case "/": return route.fulfill({ contentType: "text/html",
        body: '<!doctype html><script type="module" src="/probe.js"></script>' });
      case "/probe.js": return route.fulfill({ contentType: "text/javascript", body: outputFiles[0].text });
      case "/demo.jpg": return route.fulfill({ contentType: "image/jpeg", path: "public/demo.jpg" });
      case "/mozjpeg_enc.wasm": return route.fulfill({ contentType: "application/wasm",
        path: "node_modules/@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm" });
      default: return route.abort();
    }
  });
  await page.goto("http://127.0.0.1:38002/");
  await page.waitForFunction(() => typeof window.checkFirebird === "function", null, { timeout: 5000 });
  const report = await page.evaluate(() => window.checkFirebird());
  console.log(JSON.stringify({ browser: browser.version(), ...report }, null, 2));
  assert(!/SwiftShader/i.test(report.gpu), "Hardware WebGL is required");
  assert(report.effectChange > 0.5, "The halation control must change the reference pixels");
  for (const [region, m] of Object.entries(report.measurements)) {
    assert(m.mae < 3 && m.p99 < 12, region + " has excess preview error");
    assert(Math.abs(m.redBias) < 3, region + " has a red cast");
    assert(m.worstJoin < 3, region + " has a hard join");
  }

  if (process.argv.includes("--save")) {
    const root = await mkdtemp(join(process.platform === "darwin" ? "/private/tmp" : tmpdir(), "sg-firebird-"));
    const path = join(root, "firebird-2x.jpeg");
    const [download] = await Promise.all([
      page.waitForEvent("download"), page.evaluate(() => window.saveFirebird()),
    ]);
    await download.saveAs(path);
    assert.equal((await stat(path)).size, report.bytes);
    console.log("Saved", path);
  }
} finally {
  await browser.close();
}
