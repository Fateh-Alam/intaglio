// node scripts/check-photo-finishing.mjs [--save]
// Real PNG exports from the three local samples. No dev server or remote assets.
// --save retains the exported bytes and a small, offline proof index.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next"))("sharp");
const samples = [
  ["Firebird", "public/demo.jpg"],
  ["Blue hour", "public/samples/blue-hour.png"],
  ["Aurora", "public/samples/aurora.jpg"],
];
const save = process.argv.includes("--save");
const dest = save && await mkdtemp(join(process.platform === "darwin" ? "/private/tmp" : tmpdir(), "sg-photo-finishing-"));
if (dest) console.log("Proofs", dest);

// The browser runs the export pipeline at fixed small sizes, including
// independent PNG decoding and tiled and automatic renderer selection.
async function checkPhoto(name) {
  const { ExportEngine, loadImageTexture, DEFAULT_SETTINGS, DEFAULT_WATERMARK, WATERMARK_POSITIONS,
    DEFAULT_TITLES, layoutLayer, cropWithRatio, dragCrop, constrainStraightenedCrop, horizonCorrection } = window.api;
  const texture = await loadImageTexture("/photo.png");
  const engine = new ExportEngine();
  const { width: w, height: h } = texture.image;
  const aspect = w / h;
  const rows = [];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  function check(value, reason) {
    if (!value) throw Error(name + " · " + reason);
  }
  function delta(a, b) {
    const { width, height, data } = a;
    check(width === b.width && height === b.height, "size mismatch");
    let peak = 0, sum = 0, count = 0, left = width, right = 0, top = height, bottom = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = Math.abs(data[i] - b.data[i]), g = Math.abs(data[i + 1] - b.data[i + 1]);
      const blue = Math.abs(data[i + 2] - b.data[i + 2]);
      const d = Math.max(r, g, blue);
      sum += r + g + blue;
      peak = Math.max(peak, d);
      if (d > 2) {
        const x = i / 4 % width, y = Math.floor(i / (4 * width));
        count++;
        left = Math.min(x, left); right = Math.max(x, right);
        top = Math.min(y, top); bottom = Math.max(y, bottom);
      }
    }
    return { mean: sum / (3 * width * height), peak, count, left, top, right, bottom };
  }
  async function render(label, patch = {}, overlays, reference, maxTileSize = 1024, format = "image/png") {
    const settings = { ...DEFAULT_SETTINGS, ...patch };
    const crop = settings.crop;
    let renderer;
    const blob = await engine.exportImage(texture, settings, {
      format, overlays, quality: 1, maxTileSize: maxTileSize || undefined, onRenderer: v => { renderer = v; },
    });
    check(blob.type === format && (maxTileSize ? renderer === "webgl" : !!renderer), label + " backend or codec");
    const bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    check(width === Math.round(w * crop.width) && height === Math.round(h * crop.height), label + " dimensions");
    canvas.width = width; canvas.height = height;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = ctx.getImageData(0, 0, width, height);
    for (let i = 3; i < pixels.data.length; i += 4) check(pixels.data[i] === 255, label + " transparent edge");
    const row = { label, renderer, width, height, bytes: blob.size, format };
    if (reference) {
      row.reference = reference.label;
      row.change = delta(pixels, reference.pixels);
    }
    if (window.saveProof) {
      const data = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(blob);
      });
      row.file = await window.saveProof(data, format);
    }
    rows.push(row);
    return { pixels, row, label };
  }

  // Independent inverse mapping in source-pixel coordinates. Compare each
  // output to the unedited export, sampling in linear light as the GPU does.
  const linear = Float64Array.from({ length: 256 }, (_, v) =>
    v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const encoded = v => 255 * (v < .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
  function cropError(original, result, crop, angle) {
    const { data, width, height } = result;
    const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180);
    let sum = 0, n = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const dx = (crop.x + crop.width * (x + .5) / width - .5) * w;
      const dy = (crop.y + crop.height * (y + .5) / height - .5) * h;
      const u = c * dx + s * dy + (w - 1) / 2;
      const v = c * dy - s * dx + (h - 1) / 2;
      const a = Math.floor(u), b = Math.floor(v);
      if (a < 0 || b < 0 || a + 1 >= w || b + 1 >= h) continue;
      const tx = u - a, ty = v - b;
      for (let channel = 0; channel < 3; channel++) {
        const at = 4 * (b * w + a) + channel;
        const blend = i => linear[original.data[i]] * (1 - tx) + linear[original.data[i + 4]] * tx;
        const target = encoded(blend(at) * (1 - ty) + blend(at + w * 4) * ty);
        sum += Math.abs(target - data[4 * (y * width + x) + channel]);
        n++;
      }
    }
    check(n > width * height * 2.8, "crop outside source");
    return sum / n;
  }

  try {
    const source = await render("Original");
    const full = DEFAULT_SETTINGS.crop;
    const ratios = { Square: 1, Portrait: 4 / 5, Landscape: 5 / 4, Classic: 3 / 2,
      Tall: 2 / 3, Wide: 16 / 9, Story: 9 / 16 };
    const cropProof = async (label, crop, rotate = 0) => {
      const result = await render(label, { crop, rotate });
      result.row.sourceError = cropError(source.pixels, result.pixels, crop, rotate);
      check(result.row.sourceError < 1.1, label + " source mapping error " + result.row.sourceError);
      return result;
    };
    for (const [key, ratio] of Object.entries(ratios)) {
      const crop = cropWithRatio(full, ratio / aspect);
      const result = await cropProof(key, crop);
      check(Math.abs(result.pixels.width - ratio * result.pixels.height) < 1.5, key + " aspect ratio");
    }
    const resized = dragCrop(full, "se", { x: -.27, y: -.29 }, null);
    await cropProof("Resize", resized);
    const offCenter = dragCrop(resized, "move", { x: .22, y: .065 }, null);
    await cropProof("Move", offCenter);
    for (const angle of [-45, 45]) {
      await cropProof("Angle " + angle, constrainStraightenedCrop(full, angle, aspect, 1), angle);
    }
    const rotate = -horizonCorrection(100, 12);
    check(Math.abs(rotate + 6.8427734) < .0001, "horizon direction");
    const crop = constrainStraightenedCrop(offCenter, rotate, aspect, 1);
    const cropped = await cropProof("Straighten horizon", crop, rotate);
    const geometry = { crop, rotate };

    const title = {
      ...DEFAULT_TITLES.layers[0], enabled: true, text: "Last Light\nat dusk", x: .5, y: .5, look: "arrival",
      size: .085, overrides: { weight: 500, tracking: .025, leading: 1.12, shadow: 0, glow: 0 },
    };
    const overlay = (layer, doc = {}, mark = {}) => ({
      text: { titles: { ...DEFAULT_TITLES, layers: layer ? [layer] : [], ...doc } },
      watermark: { ...DEFAULT_WATERMARK, ...mark },
    });
    async function edit(label, input, before = source, identical = false) {
      const image = await render(label, {}, input, before);
      const { count, peak } = image.row.change;
      check(identical ? !peak : count > 5, label + " changed " + count + " pixels, peak " + peak);
      return image;
    }
    const base = await edit("Multiline title", overlay(title));
    const measure = (text, font) => { ctx.font = font; return ctx.measureText(text).width; };
    const layout = layoutLayer(title, w, h, measure);
    const ink = base.row.change;
    check(layout.lines.length === 2 && ink.top >= layout.box.y - 3 &&
      ink.bottom <= layout.box.y + layout.box.height + 3 &&
      ink.left >= layout.box.x - 3 && ink.right <= layout.box.x + layout.box.width + 3, "preview title bounds");
    const variations = {
      "Left alignment": { align: "left" }, "Right alignment": { align: "right" },
      "Larger type": { size: .12 }, "Wrap width": { maxWidth: .22 },
      "Top": { y: .12 }, "Lower third": { y: .7 }, "Bottom": { y: .88 }, "Move horizontally": { x: .67 },
      "Text": { text: "Evening\nlight" }, "Half opacity": { opacity: .5 },
    };
    for (const [label, patch] of Object.entries(variations)) {
      const result = await edit(label, overlay({ ...title, ...patch }), base);
      const change = delta(result.pixels, source.pixels);
      if (patch.opacity) check(Math.abs(change.mean / ink.mean - .5) < .05, "title opacity");
      if (patch.y) check(Math.abs((change.top + change.bottom) / (2 * h) - patch.y) < .04, label + " placement");
      if (patch.size) check(change.count > ink.count, "size response");
    }
    await edit("Hidden layer", overlay({ ...title, enabled: false }), source, true);
    await edit("Zero opacity", overlay({ ...title, opacity: 0 }), source, true);
    const styles = {
      "Serif": { font: "serif" }, "Mono": { font: "mono" }, "Condensed": { font: "condensed" },
      "Italic": { italic: true }, "Uppercase": { textCase: "upper" }, "Title case": { textCase: "title" },
      "Weight": { weight: 900 }, "Tracking": { tracking: .26 }, "Leading": { leading: 1.8 },
      "Colour": { color: "#ee8f62" }, "Shadow": { shadow: 1 }, "Glow": { glow: 1 },
      "Outline": { outline: .095 }, "Caption box": { plate: .84 },
    };
    for (const [label, overrides] of Object.entries(styles)) {
      const result = await edit(label, overlay({ ...title, overrides: { ...title.overrides, ...overrides } }), base);
      const actual = delta(result.pixels, source.pixels);
      if (overrides.tracking) check(actual.right - actual.left > ink.right - ink.left, "tracking width");
      if (overrides.leading) check(actual.bottom - actual.top > ink.bottom - ink.top, "line spacing");
    }
    await edit("Darken behind titles", overlay(null, { scrim: .95 }));
    for (const ratio of [1.85, 2, 2.39]) {
      const bars = await edit("Cinema " + ratio, overlay(null, { matte: { ...DEFAULT_TITLES.matte, ratio } }));
      const { data } = bars.pixels;
      const middle = Math.floor(h / 2) * w * 4;
      check(!data[0] && !data[1] && !data[2] &&
        data.slice(middle, middle + w * 4).every((v, i) => source.pixels.data[middle + i] === v), "matte bars");
    }
    const mark = { enabled: true, text: "PROOF", size: .6, opacity: .85, position: "center" };
    let center;
    for (const { id, label } of WATERMARK_POSITIONS) {
      const result = await edit("Watermark · " + label, overlay(null, {}, { ...mark, position: id }));
      const p = result.row.change;
      const x = (p.left + p.right) / (2 * w), y = (p.top + p.bottom) / (2 * h);
      if (id === "center") center = result;
      const expectedX = id === "center" ? .5 : id.endsWith("left") ? .1 : .9;
      const expectedY = id === "center" ? .5 : id.startsWith("top") ? .1 : .9;
      check(Math.abs(x - expectedX) < .12 && Math.abs(y - expectedY) < .12, "watermark anchor " + id);
    }
    for (const [key, value] of Object.entries({ opacity: .25, size: .12, text: "DEMO" })) {
      await edit("Watermark " + key, overlay(null, {}, { ...mark, [key]: value }), center);
    }

    // Compare actual encoded files across the automatic path, forced WebGL and
    // deliberately small tiles. The JPEG exercises multiple restart bands.
    const composite = overlay(title, { scrim: .42 }, { ...mark, position: "bottom-right" });
    const main = await render("Finished", geometry, composite, cropped);
    check(main.row.change.count > 100, "missing combined overlays");
    for (const [label, size, format, tolerance] of [
      ["Automatic", 0, "image/png", 1.1], ["Tiled PNG", 160, "image/png", .2],
      ["Tiled JPEG", 160, "image/jpeg", 2.5],
    ]) {
      const result = await render(label, geometry, composite, main, size, format);
      check(result.row.change.mean < tolerance, label + " mismatch " + result.row.change.mean);
    }
    return { name, width: w, height: h, rows };
  } finally { texture.dispose(); engine.dispose(); }
}

// Mount the actual editor overlay at a fractional fitted crop size. Verify
// the canvas against the same unrounded geometry at export resolution.
async function checkLiveOverlay() {
  const { DEFAULT_TITLES, DEFAULT_WATERMARK, renderOverlays, ensureOverlayFonts, mountStage } = window.api;
  const host = document.createElement("div");
  const width = 256.1, height = width * 1369 / 2080;
  host.style.cssText = "position:relative;width:" + width + "px;height:" + height + "px";
  document.body.append(host);
  const stage = mountStage(host);
  const paint = (input, zoom = 1) => {
    host.style.transform = "scale(" + zoom + ")";
    stage.update({ ...input, width, height, zoom });
    const canvas = host.querySelector("canvas");
    canvas.style.width = canvas.style.height = "100%";
    return canvas;
  };
  const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const entered = { ...DEFAULT_TITLES.layers[0], text: "No rain through the city", enabled: true,
    size: .046, maxWidth: .24, look: "arrival", overrides: { weight: 400, tracking: .04, shadow: 0 } };
  const input = (layers, watermark = DEFAULT_WATERMARK) => ({ text: { titles: { ...DEFAULT_TITLES, layers } }, watermark });
  function ink(canvas) {
    const { width, height } = canvas;
    const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
    let left = width, top = height, right = 0, bottom = 0;
    for (let i = 0; i < width * height; i++) {
      if (data[i * 4 + 3] < 80) continue;
      left = Math.min(left, i % width); right = Math.max(right, i % width);
      top = Math.min(top, Math.floor(i / width)); bottom = Math.max(bottom, Math.floor(i / width));
    }
    if (right <= left || bottom <= top) throw Error("Missing overlay");
    return [(right - left + 1) / width, (bottom - top + 1) / height];
  }
  const current = input([entered]);
  const mark = input([], { ...DEFAULT_WATERMARK, enabled: true, text: "SILVERGRAIN STUDIO", position: "center", opacity: 1 });
  const load = document.fonts.load.bind(document.fonts);
  let release, delayed = false;
  const pending = new Promise(resolve => { release = resolve; });
  try {
    await Promise.all([ensureOverlayFonts(current), ensureOverlayFonts(mark)]);
    // Finish a previous typeface request after a newer title is on screen.
    document.fonts.load = (font, text) => {
      if (!font.includes("Bebas")) return load(font, text);
      delayed = true;
      return pending;
    };
    paint(input([{ ...DEFAULT_TITLES.layers[0], enabled: true }]));
    await settle();
    const live = paint(current);
    await settle();
    const original = live.toDataURL();
    release([]);
    await settle();
    if (!delayed || live.toDataURL() !== original) throw Error("A stale font request repainted an older title");
    const report = {};
    for (const [name, overlay] of [["title", current], ["watermark", mark]]) {
      const target = document.createElement("canvas");
      target.width = 2080; target.height = 1369;
      renderOverlays(target.getContext("2d"), target.width, target.height, overlay);
      const expected = ink(target);
      for (const zoom of [1, 2]) {
        const canvas = paint(overlay, zoom);
        await settle();
        if (canvas.width !== Math.round(width * zoom)) throw Error("Zoom did not resize the overlay");
        const actual = ink(canvas);
        const drift = actual.map((v, i) => Math.abs(v - expected[i]));
        if (drift[0] > .01 || drift[1] > .012) throw Error(name + " drift " + JSON.stringify({ actual, expected }));
        report[name + zoom] = drift;
      }
    }
    return report;
  } finally {
    release([]);
    document.fonts.load = load;
    stage.unmount();
    host.remove();
  }
}

const bundle = await build({
  // TitleStage imports the interface context and its mode icon stylesheet.
  // Give esbuild a virtual output directory for these separate JS/CSS files.
  outdir: "finishing-proof",
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { createElement } from "react";
      import { createRoot } from "react-dom/client";
      import { flushSync } from "react-dom";
      import { TitleStage } from "./app/editor/text/TitleStage";
      import { renderOverlays, ensureOverlayFonts } from "./app/editor/render/overlayCompositor";
      function mountStage(host) {
        const root = createRoot(host);
        return {
          update: props => flushSync(() => root.render(createElement(TitleStage, props))),
          unmount: () => root.unmount(),
        };
      }
      import { ExportEngine } from "./app/editor/render/ExportEngine";
      import { loadImageTexture } from "./app/editor/render/sourceTexture";
      import { DEFAULT_SETTINGS, DEFAULT_WATERMARK, WATERMARK_POSITIONS } from "./app/editor/pageTypes";
      import { DEFAULT_TITLES } from "./app/editor/text/titleModel";
      import { layoutLayer } from "./app/editor/text/titleEngine";
      import { cropWithRatio, dragCrop, constrainStraightenedCrop, horizonCorrection } from "./app/lib/cropGeometry";
      window.api = { mountStage, renderOverlays, ensureOverlayFonts, ExportEngine, loadImageTexture, DEFAULT_SETTINGS, DEFAULT_WATERMARK, WATERMARK_POSITIONS,
        DEFAULT_TITLES, layoutLayer, cropWithRatio, dragCrop, constrainStraightenedCrop, horizonCorrection };
    `,
  },
  bundle: true, jsx: "automatic", write: false, format: "esm", platform: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
});
const browser = await chromium.launch({ args: ["--use-angle=metal"] });
const report = [];
let counter = 0;
try {
  const page = await browser.newPage();
  const problems = [];
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") problems.push(message.text());
  });
  if (dest) await page.exposeFunction("saveProof", async (data, format) => {
    const filename = String(counter++).padStart(3, "0") + (format === "image/png" ? ".png" : ".jpg");
    await writeFile(join(dest, filename), Buffer.from(data, "base64"));
    return filename;
  });
  let photo;
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://localhost") return route.abort();
    const path = url.pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html",
      body: '<!doctype html><link rel="stylesheet" href="/fonts/editor.css"><script type="module" src="/run.js"></script>' });
    if (path === "/run.js") return route.fulfill({ contentType: "text/javascript", body: bundle.outputFiles.find(file => file.path.endsWith(".js")).text });
    if (path === "/photo.png") return route.fulfill({ contentType: "image/png", body: photo });
    if (path === "/squoosh_png_bg.wasm") return route.fulfill({
      contentType: "application/wasm", path: "node_modules/@jsquash/png/codec/pkg/squoosh_png_bg.wasm" });
    if (path === "/mozjpeg_enc.wasm") return route.fulfill({
      contentType: "application/wasm", path: "node_modules/@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm" });
    if (path === "/fonts/editor.css" || /^\/fonts\/[\w.-]+\.woff2$/.test(path))
      return route.fulfill({ path: "app" + path });
    if (/^\/engine\/[\w.-]+\.wgsl$/.test(path))
      return route.fulfill({ contentType: "text/plain", path: "public" + path });
    problems.push("Unexpected request " + path);
    return route.abort();
  });
  // Playwright fulfills all requests from this process. No listening socket.
  await page.goto("http://localhost/");
  await page.waitForFunction(() => window.api, null, { timeout: 5000 });
  console.log("Live overlay size error, as share of frame", await page.evaluate(checkLiveOverlay));
  for (const [name, path] of samples) {
    photo = await sharp(path).resize(512, 512, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
    const result = await page.evaluate(checkPhoto, name);
    report.push(result);
    const { rows, width, height } = result;
    console.log(name, width, height, rows.length, "exports", {
      maxCropMAE: Math.max(...rows.map(row => row.sourceError || 0)),
      final: rows.slice(-3).map(row => [row.label, row.renderer, row.change.mean]),
    });
    assert.deepEqual(problems, []);
  }
} finally { await browser.close(); }

if (dest) {
  await writeFile(join(dest, "measurements.json"), JSON.stringify(report, null, 2));
  const table = report[0].rows.map(({ label }, index) => {
    const cells = report.map(({ name, rows }) => {
      const { file, width, height, renderer } = rows[index];
      return `<td><a href="${file}"><img src="${file}" loading="lazy" alt="${name} · ${label}"></a>
        <small>${width} × ${height} · ${renderer}</small></td>`;
    });
    return `<tr><th scope="row">${label}</th>${cells.join("")}</tr>`;
  });
  const headings = report.map(({ name }) => "<th>" + name + "</th>").join("");
  await writeFile(join(dest, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Silvergrain · Finishing</title>
<style>body{color:#efe8dc;background:#131314;font:14px/1.5 system-ui;margin:2vw}
h1{font:36px Georgia}table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{padding:8px;border-bottom:1px solid #343435}tr th:first-child{text-align:left;width:17%;overflow-wrap:anywhere}
thead th{position:sticky;top:0;background:#242425}td{text-align:center}
img{width:100%;max-height:320px;object-fit:contain}a{color:#e1a47e}
small{font:11px monospace;color:#c7c6c4}</style><h1>Silvergrain · Finishing</h1>
<p>Each sample is limited to 512 px on its long side. Select a picture to open the exported file.
<a href="measurements.json">Measurements</a></p><table><thead><tr><th>Trial</th>${headings}</tr></thead>
<tbody>${table.join("")}</tbody></table></html>`);
}
console.log("Verified", report.reduce((sum, photo) => sum + photo.rows.length, 0), "exports");
