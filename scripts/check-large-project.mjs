// Run against the local production web build, in one disposable browser at a time.
// NEAR_MIB=3 node scripts/check-large-project.mjs chrome   (quick rehearsal)
// node scripts/check-large-project.mjs chrome              (1018 MiB)
// node scripts/check-large-project.mjs webkit
// The padded JPEG stresses archive size independently of image resolution.
// Only the bundled Firebird, test results and optional local fixture are used.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { chromium, webkit, expect } from "@playwright/test";
const require = createRequire(import.meta.url);
const sharp = require(require.resolve("sharp", { paths: [require.resolve("next")] }));
const kind = process.argv[2] || "chrome";
assert(["chrome", "webkit"].includes(kind), "Use chrome or webkit");
const baseURL = process.env.NEAR_URL || "http://127.0.0.1:3460";
assert(["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname), "Use a loopback server.");
const output = path.resolve(process.env.NEAR_REPORT_DIR || "test-results/large-project");
fs.mkdirSync(output, { recursive: true });
const MiB = 1024 * 1024;
const bytes = Number(process.env.NEAR_MIB || 1018) * MiB;
assert(Number.isInteger(bytes) && bytes > 0 && bytes <= 1024 * MiB);
const wait = Number(process.env.NEAR_TIMEOUT || 240000);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "silvergrain-near-"));
const profile = path.join(root, "profile");
const jpeg = path.join(root, "Near limit.jpg");
const project = path.join(root, "Near limit.silvergrain");
const events = [];
const errors = [];
const startTime = Date.now();
const reportFile = path.join(output, "near-" + kind + "-" + bytes / MiB + ".json");
function log(step, data = {}) {
  const entry = { step, elapsedSeconds: Math.round((Date.now() - startTime) / 100) / 10, ...data };
  console.log(JSON.stringify(entry));
  events.push(entry);
  fs.writeFileSync(reportFile, JSON.stringify({ kind, baseURL, bytes, events, errors }, null, 2));
}
let context;
async function cleanup() {
  if (context) await context.close().catch(() => {});
  context = undefined;
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 400 });
  log("cleanup", { removed: !fs.existsSync(root) });
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
  errors.push(signal);
  cleanup().finally(() => process.exit(1));
});

async function hashRange(filename, start, length) {
  const hash = createHash("sha256");
  for await (const block of fs.createReadStream(filename, { start, end: start + length - 1, highWaterMark: MiB })) hash.update(block);
  return hash.digest("hex");
}

// Read the compact directory and manifest independently of Silvergrain.
// Verify the stored original with a streaming hash of its exact range.
async function audit(file, sourceHash) {
  const length = fs.statSync(file).size;
  assert(length > bytes && length <= 1024 * MiB, "Project size exceeds the format limit or misses the original");
  const fd = fs.openSync(file, "r");
  try {
    function read(offset, count) {
      assert(count <= 8 * MiB && offset >= 0 && offset + count <= length);
      const data = Buffer.alloc(count);
      assert.equal(fs.readSync(fd, data, 0, count, offset), count);
      return data;
    }
    const end = read(length - 22, 22);
    assert.equal(end.readUInt32LE(), 0x06054b50);
    const central = read(end.readUInt32LE(16), end.readUInt32LE(12));
    const rows = new Map();
    for (let i = 0; i < central.length;) {
      assert.equal(central.readUInt32LE(i), 0x02014b50);
      const nameLength = central.readUInt16LE(i + 28);
      const name = central.toString("utf8", i + 46, i + 46 + nameLength);
      const local = central.readUInt32LE(i + 42);
      const header = read(local, 30);
      const offset = local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
      rows.set(name, { offset, method: central.readUInt16LE(i + 10), size: central.readUInt32LE(i + 20) });
      i += 46 + nameLength + central.readUInt16LE(i + 30) + central.readUInt16LE(i + 32);
    }
    const row = rows.get("manifest.json");
    const payload = read(row.offset, row.size);
    const { document: doc, assets } = JSON.parse(row.method === 8 ? inflateRawSync(payload, { maxOutputLength: 8 * MiB }) : payload);
    const source = rows.get(doc.source.path);
    assert.equal(source.method, 0);
    assert.equal(source.size, bytes);
    assert.equal(doc.source.sha256, sourceHash);
    assert.equal(await hashRange(file, source.offset, bytes), sourceHash);
    const settings = doc.editorSettingsSnapshot;
    assert.equal(settings.brightness, 0.5);
    const brush = settings.masks.find(mask => mask.type === "brush");
    assert(brush?.params.strokes.some(stroke => stroke.points.length > 1), "Missing mask stroke");
    assert(JSON.stringify(doc.overlays.titles).includes("NEAR LIMIT"), "Missing editable lettering");
    const overlay = assets.find(asset => asset.kind === "exposure");
    assert(overlay && rows.has(overlay.path) && settings.secondExposure.assetId === overlay.id);
    assert.equal(settings.secondExposure.blend, "screen");
    log("archive verified", { bytes: length, sourceHash, exposure: settings.brightness, maskStrokes: brush.params.strokes.length,
      overlay: overlay.originalName, layers: doc.overlays.titles.layers.length, history: doc.history.length });
  } finally { fs.closeSync(fd); }
}

function button(page, name) { return page.getByRole("button", { name, exact: typeof name === "string" }); }
function ev(page) { return page.getByRole("slider", { name: "Exposure", exact: true }); }
async function choose(page, action, filename) {
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), action.click()]);
  await picker.setFiles(filename, { timeout: wait });
}
async function download(page, action) {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: wait }), action.click()]);
  const location = await file.path();
  assert(location, await file.failure() || "No local download");
  return { file, location };
}
async function png(page, label) {
  await button(page, "Export").click();
  await button(page, "PNG").click();
  const { location } = await download(page, button(page, /^Export Single/));
  const data = fs.readFileSync(location);
  assert.equal(data.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

  // Different deflate streams can represent the same pixels. Compare the
  // decoded image including alpha, using the renderer's one-level tolerance.
  const { data: pixels, info } = await sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 2000);
  assert.equal(info.height, 2500);
  log(label, { bytes: data.length, width: info.width, height: info.height,
    rgba: createHash("sha256").update(pixels).digest("hex") });
  await page.keyboard.press("Escape");
  return pixels;
}
function compare(label, reference, actual) {
  assert.equal(actual.length, reference.length);
  let maxDelta = 0, changed = 0;
  for (let i = 0; i < reference.length; i++) {
    const delta = Math.abs(reference[i] - actual[i]);
    if (delta) changed++;
    maxDelta = Math.max(maxDelta, delta);
  }
  log(label + " pixel comparison", { maxDelta, changed, channels: reference.length });
  if (maxDelta > 1) errors.push(label + " exceeded one channel level after reopening");
}

async function launch() {
  const engine = kind === "webkit" ? webkit : chromium;
  context = await engine.launchPersistentContext(profile, {
    ...(kind === "chrome" ? { executablePath: process.env.CHROME_BETA || "/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta" } : {}),
    baseURL, downloadsPath: path.join(root, "downloads"), acceptDownloads: true,
    viewport: { width: 1440, height: 960 }, headless: !process.env.HEADED,
  });
  context.setDefaultTimeout(30000);
  await context.addInitScript(() => {
    localStorage.setItem("silvergrain:first-light:1", "1");
    localStorage.setItem("silvergrain:interface:1", JSON.stringify("tactile"));
  });
  const page = await context.newPage();
  page.on("pageerror", e => { errors.push(e.message); log("page error", { message: e.message }); });
  page.on("dialog", d => {
    errors.push(d.message());
    log("dialog", { message: d.message() });
    void d.dismiss();
  });
  page.on("console", m => {
    if (m.type() === "error") log("console error", { text: m.text().slice(0, 400),url:m.location().url?.slice(0,160) });
  });
  page.on("crash", () => { errors.push("Renderer crash"); log("renderer crash"); });
  return page;
}
async function start(page, offline) {
  await context.setOffline(offline);
  await page.goto("/editor", { waitUntil: "domcontentloaded" });
  await page.getByText("Open Photograph", { exact: true }).waitFor();
  const probe = await page.evaluate(async () => ({
    browser: navigator.userAgent, online: navigator.onLine,
    controlled: Boolean(navigator.serviceWorker?.controller),
    opfsWriter: typeof window.FileSystemFileHandle?.prototype.createWritable,
    storage: await navigator.storage?.estimate?.(),
  }));
  log(offline ? "offline startup" : "online startup", probe);
  if (offline) assert.equal(probe.online, false, "Offline emulation unavailable");
}
async function verifyReopened(page, label) {
  await expect(ev(page)).toHaveAttribute("aria-valuenow", "0.5", { timeout: wait });
  // Exercise the settled recovery path independently of any concurrent write.
  // A quota failure must still report a failed checkpoint rather than time out.
  await page.getByText(/^(Saved on this device|Local save failed)/).first().waitFor({ state: "attached", timeout: wait });
  if (await page.getByText(/^Local save failed/).count()) errors.push(label + " checkpoint failed");
  await page.locator('[data-task=text]').click();
  await expect(page.getByRole("textbox", { name: "Layer text", exact: true })).toHaveValue("NEAR LIMIT", { timeout: wait });
  await page.locator('[data-task=effects]').click();
  await button(page, "Double Exposure").click();
  await page.getByText("Aurora.jpg", { exact: true }).waitFor();
  await expect(page.getByLabel("Blend mode")).toHaveValue("screen");
  log(label + " restored exposure, lettering and overlay");
  return png(page, label + " PNG");
}

async function run() {
  log("begin", { root, bytes, kind, baseURL });
  const original = path.resolve("public/demo.jpg");
  assert(fs.statSync(original).size < bytes);
  fs.copyFileSync(original, jpeg);
  fs.truncateSync(jpeg, bytes); // sparse zero padding following the real JPEG end marker
  const sourceHash = await hashRange(jpeg, 0, bytes);
  log("fixture", { bytes, original, sourceHash });
  let page = await launch();
  await start(page, false);
  await choose(page, page.getByText("Open Photograph", { exact: true }), jpeg);
  await expect(ev(page)).toHaveAttribute("aria-valuenow", "0", { timeout: wait });
  await ev(page).press("Shift+ArrowRight");
  await expect(ev(page)).toHaveAttribute("aria-valuenow", "0.5");
  log("original opened and exposed");
  await page.locator('[data-task=masks]').click();
  await button(page, /^Brush/).click();
  const surface = page.getByTestId("mask-brush-surface");
  await surface.waitFor();
  const rect = await surface.boundingBox();
  await page.mouse.move(rect.x + rect.width * 0.2, rect.y + rect.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.8, rect.y + rect.height * 0.3, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.press("o");
  await ev(page).press("End");
  await page.locator('[data-task=develop]').click();
  await page.locator('[data-task=effects]').click();
  await button(page, "Double Exposure").click();
  await button(page, /Use practice overlay/).click();
  await page.getByText("Aurora.jpg", { exact: true }).waitFor();
  await page.getByLabel("Blend mode").selectOption("screen");
  await page.getByLabel("Blend mode").blur();
  await page.locator('[data-task=text]').click();
  await button(page, "Add text").click();
  await page.getByRole("textbox", { name: "Layer text", exact: true }).fill("NEAR LIMIT");
  await page.getByRole("textbox", { name: "Layer text", exact: true }).blur();
  await expect(page.locator(".type-move").first()).toHaveAccessibleName(/NEAR LIMIT/);
  log("mask, second exposure and lettering applied");
  const reference = await png(page, "reference PNG");
  await page.getByText(/^(Saved on this device|Local save failed)/).first().waitFor({ state: "attached", timeout: wait });
  const draftSaved = await page.getByText("Saved on this device", { exact: true }).count() > 0;
  log("draft checkpoint", { draftSaved });
  if (!draftSaved) errors.push("Local draft did not save");
  await button(page, "File").click();
  const { location, file } = await download(page, page.getByRole("menuitem", { name: /^Save as Project/ }));
  assert.match(file.suggestedFilename(), /\.silvergrain$/i);
  // A hard link keeps the downloaded archive across browser teardown, with
  // its actual extension, without a second >1 GB copy or any RPC payload.
  try { fs.linkSync(location, project); } catch { fs.copyFileSync(location, project); }
  await audit(project, sourceHash);
  if (process.env.KEEP_FIXTURE === "1") {
    const keep = path.join(output, "proof-" + bytes / MiB + ".silvergrain");
    fs.copyFileSync(project, keep, fs.constants.COPYFILE_EXCL | fs.constants.COPYFILE_FICLONE);
  }
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker) return false;
    await navigator.serviceWorker.ready;
    for (const name of await caches.keys()) {
      const keys = await (await caches.open(name)).keys();
      if (keys.some(key => new URL(key.url).pathname === "/editor")) return true;
    }
    return false;
  }, undefined, { timeout: 45000 });
  await context.close();
  context = undefined;
  log("browser closed");
  page = await launch();
  try {
    await start(page, true);
  } catch (error) {
    errors.push("Offline restart failed: " + error.message);
    log("offline restart failed, continuing online to test the saved file");
    await start(page, false);
  }
  if (draftSaved) {
    try {
      await button(page, "Continue editing · " + path.basename(jpeg)).click();
      const draft = await verifyReopened(page, "draft");
      compare("draft", reference, draft);
    } catch (error) { errors.push("Draft recovery: " + error.message); log("draft recovery failed"); }
    await page.goto("/editor", { waitUntil: "domcontentloaded" });
  }
  await choose(page, button(page, /^Open Silvergrain \.silvergrain project/).first(), project);
  const reopened = await verifyReopened(page, "portable file");
  compare("project", reference, reopened);
  if (errors.length) throw new Error(errors.join("\n"));
  log("passed");
}

run().catch(async error => {
  errors.push(error.stack || error.message);
  const page = context?.pages().at(-1);
  if (page && !page.isClosed()) {
    await page.screenshot({ path: reportFile + ".png", timeout: 6000 }).catch(() => {});
  }
  log("failed", { error: error.message });
  process.exitCode = 1;
}).finally(cleanup);
