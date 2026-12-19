import { chromium, expect, test, webkit, type Page } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";

const photoName = "recovery-photo.png";
async function openPhoto(page: Page) {
  await page.goto("/editor");
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Open Photograph", { exact: true }).click();
  await (await chooser).setFiles({
    name: photoName, mimeType: "image/png", buffer: await readFile("public/parity/native-fixture.png"),
  });
  if (await page.evaluate(() => innerWidth < 768)) await page.getByRole("button", { name: "Continue anyway" }).click();
  await expect(page.getByText("Saved on this device", { exact: true })).toBeAttached();
}

async function changeExposure(page: Page) {
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
  const initial = await exposure.getAttribute("aria-valuenow");
  await exposure.press("ArrowRight");
  await expect(exposure).not.toHaveAttribute("aria-valuenow", initial!);
  await expect(page.getByText("Saved on this device", { exact: true })).toBeAttached();
  return await exposure.getAttribute("aria-valuenow");
}

test("an edited original survives a full browser process restart and exports again", async ({ browserName, baseURL }) => {
  test.skip(process.env.ETCH_TARGET === "desktop", "Persistent web service worker test");
  test.setTimeout(100_000);
  const dir = await mkdtemp(path.join(os.tmpdir(), "etch-recovery-"));
  const engine = browserName === "webkit" ? webkit : chromium;
  const start = async () => {
    const persistent = await engine.launchPersistentContext(dir, { baseURL, viewport: { width: 1300, height: 850 } });
    // This profile is new to the editor; it is testing recovery, not the first-run introduction.
    await persistent.addInitScript(() => localStorage.setItem("silvergrain:first-light:1", "1"));
    return persistent;
  };
  let context = await start();
  try {
    const first = await context.newPage();
    await openPhoto(first);
    const exposure = await changeExposure(first);
    await first.evaluate(async () => { await navigator.serviceWorker.ready; });
    await context.close();
    context = await start();
    if (browserName === "chromium") await context.setOffline(true);
    const second = await context.newPage();
    await second.goto("/editor");
    await second.getByRole("button", { name: "Continue editing · " + photoName }).click();
    await expect(second.getByRole("slider", { name: "Exposure", exact: true })).toHaveAttribute("aria-valuenow", exposure!);
    await second.getByRole("button", { name: "Export", exact: true }).click();
    await second.getByRole("button", { name: "PNG", exact: true }).click();
    const saving = second.waitForEvent("download");
    await second.getByRole("button", { name: "Export Single" }).click();
    const bytes = await readFile((await (await saving).path())!);
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    await expect(second.getByRole("slider", { name: "Exposure", exact: true })).toHaveAttribute("aria-valuenow", exposure!);
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test.describe("touch save", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test("cancel, export and save the project keep the same editor document", async ({ page }) => {
    await openPhoto(page);
    const token = await page.evaluate(() => document.documentElement.dataset.testDocument = crypto.randomUUID());
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "PNG", exact: true }).click();
    await page.getByRole("button", { name: "Export Single" }).click();
    const ready = page.getByRole("dialog", { name: "File ready to save" });
    await ready.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog", { name: "Export Image" })).toBeVisible();
    await page.getByRole("button", { name: "Export Single" }).click();
    await expect(ready).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ready).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Export Image" })).toBeVisible();
    await page.getByRole("button", { name: "Export Single" }).click();
    const png = page.waitForEvent("download");
    await ready.getByRole("link", { name: "Download file" }).click();
    expect((await readFile((await (await png).path())!)).subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
    const project = page.waitForEvent("download");
    await ready.getByRole("link", { name: "Download file" }).click();
    const entries = unzipSync(await readFile((await (await project).path())!));
    expect(JSON.parse(strFromU8(entries["manifest.json"])).document.source.originalName).toBe(photoName);
    expect(await page.evaluate(() => document.documentElement.dataset.testDocument)).toBe(token);
  });
});

test("carousel and batch downloads contain all requested photographs", async ({ page }) => {
  await openPhoto(page);
  await changeExposure(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  const carousel = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export Carousel/ }).click();
  const slides = unzipSync(await readFile((await (await carousel).path())!));
  expect(Object.keys(slides).sort()).toEqual(["01-before.png", "02-after.png", "03-contact-sheet.png"]);
  for (const bytes of Object.values(slides)) expect(Buffer.from(bytes.slice(0, 8)).toString("hex")).toBe("89504e470d0a1a0a");
  expect(slides["01-before.png"]).not.toEqual(slides["02-after.png"]);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Batch export/ }).click();
  const batch = page.getByRole("dialog", { name: "Local batch export" });
  const buffer = await readFile("public/parity/native-fixture.png");
  await batch.locator('input[type="file"]').setInputFiles(["one", "two"].map(stem => ({ name: stem + ".png", mimeType: "image/png", buffer })));
  const output = page.waitForEvent("download");
  await batch.getByRole("button", { name: /zip|run batch/i }).click();
  const files = unzipSync(await readFile((await (await output).path())!));
  expect(Object.keys(files).sort()).toEqual(["batch-manifest.json", "outputs/one.png", "outputs/two.png"]);
  expect(JSON.parse(strFromU8(files["batch-manifest.json"])).items).toHaveLength(2);
});

async function simulateFullDevice(page: Page) {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "edits") throw new DOMException("Simulated full storage", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
}

test("a full device retains its previous complete checkpoint", async ({ page }) => {
  await openPhoto(page);
  const saved = await changeExposure(page);
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
  await simulateFullDevice(page);
  await exposure.press("ArrowRight");
  await expect(page.getByText(/Local save failed/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Continue editing · " + photoName }).click();
  await expect(exposure).toHaveAttribute("aria-valuenow", saved!);
});

test("installed web launch restores the saved project and leaves an active edit untouched on cancel", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "launchQueue", { configurable: true, value: {
      setConsumer: (consumer: (params: { files: unknown[] }) => void) => {
        Object.assign(window, { launchProject: (file: File) => consumer({ files: [{ name: file.name, getFile: async () => file }] }) });
      },
    } });
  });
  await openPhoto(page);
  const saved = await changeExposure(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  const bytes = Array.from(await readFile((await (await download).path())!));
  await page.reload();
  await page.getByText("Open Photograph", { exact: true }).waitFor();
  const launch = () => page.evaluate(data => {
    const app = window as Window & { launchProject?: (file: File) => void };
    app.launchProject!(new File([new Uint8Array(data)], "scene.silvergrain"));
  }, bytes);
  await page.waitForFunction(() => "launchProject" in window);
  await launch();
  const slider = page.getByRole("slider", { name: "Exposure", exact: true });
  await expect(slider).toHaveAttribute("aria-valuenow", saved!);
  const adjusted = await changeExposure(page);
  const confirm = page.waitForEvent("dialog").then(async dialog => {
    const message = dialog.message();
    await dialog.dismiss();
    return message;
  });
  await launch();
  expect(await confirm).toContain("scene.silvergrain");
  await expect(slider).toHaveAttribute("aria-valuenow", adjusted!);
  // Delay archive verification and edit the photo after accepting the open.
  await page.evaluate(() => {
    const slice = File.prototype.slice;
    File.prototype.slice = function (...args) {
      const blob = slice.apply(this, args);
      if (this.name !== "scene.silvergrain") return blob;
      File.prototype.slice = slice;
      const read = blob.arrayBuffer.bind(blob);
      blob.arrayBuffer = async () => {
        await new Promise(resolve => Object.assign(window, { continueRead: () => resolve(null) }));
        return read();
      };
      return blob;
    };
  });
  page.once("dialog", dialog => dialog.accept());
  await launch();
  await page.waitForFunction(() => "continueRead" in window);
  const newest = await changeExposure(page);
  await page.evaluate(() => (window as Window & { continueRead?: () => void }).continueRead!());
  // The next launch is serialized behind the first. Its prompt proves the
  // blocked verification completed, even on slower WebKit builds.
  const secondPrompt = page.waitForEvent("dialog").then(dialog => dialog.dismiss());
  await launch();
  await secondPrompt;
  await expect(slider).toHaveAttribute("aria-valuenow", newest!);
  await simulateFullDevice(page);
  await slider.press("ArrowRight");
  await expect(page.getByText(/Local save failed/)).toBeVisible();
  const failedValue = await slider.getAttribute("aria-valuenow");
  const warning = page.waitForEvent("dialog").then(async dialog => {
    const message = dialog.message();
    await dialog.accept();
    return message;
  });
  await launch();
  expect(await warning).toContain("Your edit is still open");
  await expect(slider).toHaveAttribute("aria-valuenow", failedValue!);
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download.endsWith(".silvergrain")) click.call(this);
    };
  });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  await expect(page.getByText(/Local save failed — check your download/)).toBeAttached();
  await expect.poll(() => page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).toBe(true);
  const prompts: string[] = [];
  page.on("dialog", async dialog => { prompts.push(dialog.message()); await dialog.dismiss(); });
  await launch();
  await expect.poll(() => prompts.length).toBe(2);
  expect(prompts[0]).toContain("finished downloading");
  expect(prompts[1]).toContain("Your edit is still open");
  await expect(slider).toHaveAttribute("aria-valuenow", failedValue!);
});

test("a rejected ZIP stays retryable and duplicate filenames stay in input order", async ({ page }) => {
  await openPhoto(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Batch export/ }).click();
  const batch = page.getByRole("dialog", { name: "Local batch export" });
  const buffer = await readFile("public/parity/native-fixture.png");
  await batch.locator('input[type="file"]').setInputFiles(["Photo", "PHOTO"].map(stem => ({ name: stem + ".png", mimeType: "image/png", buffer })));
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download.endsWith(".zip")) {
        HTMLAnchorElement.prototype.click = click;
        throw new Error("Download unavailable");
      }
      click.call(this);
    };
  });
  page.once("dialog", dialog => dialog.accept());
  const run = batch.getByRole("button", { name: /Export ZIP/ });
  await run.click();
  await expect(batch.getByText(/ZIP not saved/)).toHaveCount(2);
  const output = page.waitForEvent("download");
  await run.click();
  const files = unzipSync(await readFile((await (await output).path())!));
  const items = JSON.parse(strFromU8(files["batch-manifest.json"])).items;
  expect(items[0]).toMatchObject({ sourceName: "Photo.png", outputName: expect.stringMatching(/^photo\./), failure: null });
  expect(items[1]).toMatchObject({ sourceName: "PHOTO.png", outputName: expect.stringMatching(/^photo-2\./), failure: null });
  await expect(run).toBeDisabled();
});
