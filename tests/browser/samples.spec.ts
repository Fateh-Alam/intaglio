import { expect, test, type Locator, type Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { readFile } from "node:fs/promises";
import type { AssetReference, IntaglioDocumentV2 } from "../../app/types/document";

const photos = [
  { title: "Blue hour", originalName: "Blue hour.png", file: "public/samples/blue-hour.png", width: 420, height: 280 },
  { title: "Firebird", originalName: "Firebird", file: "public/demo.jpg", width: 2000, height: 2500 },
  { title: "Aurora", originalName: "Aurora.jpg", file: "public/samples/aurora.jpg", width: 570, height: 375 },
] as const;
type Photo = (typeof photos)[number];

async function picker(page: Page) {
  const panel = page.getByRole("dialog", { name: "Sample photos", exact: true });
  await expect(panel).toBeVisible();
  const choices = panel.getByRole("group", { name: "Choose a photo", exact: true }).getByRole("button");
  await expect(choices).toHaveCount(photos.length);
  for (const [index, photo] of photos.entries()) {
    await expect(choices.nth(index)).toHaveAccessibleName(photo.title);
    await expect(choices.nth(index)).toHaveAttribute("aria-pressed", String(index === 0));
  }
  await expect(panel.getByRole("button", { name: "Edit photo", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: /Open RAW|Edit JPEG|Try depth blur/ })).toHaveCount(0);
  return panel;
}

async function browse(page: Page) {
  await page.getByRole("button", { name: "Browse sample photos", exact: true }).click();
  return picker(page);
}

async function browseFromFile(page: Page) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  const browse = page.getByRole("menuitem", { name: "Browse sample photos…", exact: true });
  await expect(browse).toBeEnabled();
  const url = page.url();
  const current = await page.evaluateHandle(() => document);
  await browse.click();
  const panel = await picker(page);
  expect(page.url()).toBe(url);
  expect(await current.evaluate(before => before === document)).toBe(true);
  await current.dispose();
  return panel;
}

async function saved(page: Page) {
  await expect(page.getByText("Saved on this device", { exact: true })).toBeAttached({ timeout: 25_000 });
}

async function edit(page: Page, panel: Locator, photo: Photo) {
  const choice = panel.getByRole("button", { name: photo.title, exact: true });
  if (photo !== photos[0]) await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "Edit photo", exact: true }).click();
  await expect(panel).toBeHidden();
  await saved(page);
}

async function verifyOriginal(page: Page, photo: Photo) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  const saving = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  const download = await saving;
  expect(download.suggestedFilename()).toMatch(/\.silvergrain$/i);
  const entries = unzipSync(await readFile((await download.path())!));
  const manifest = JSON.parse(strFromU8(entries["manifest.json"])) as {
    assets: AssetReference[];
    document: IntaglioDocumentV2;
  };
  const { originalName, width, height } = photo;
  expect(manifest.document.source).toMatchObject({ originalName, width, height });
  const originals = manifest.assets.filter(asset => asset.kind === "source");
  expect(originals).toHaveLength(1);
  expect(originals[0].id).toBe(manifest.document.source!.id);
  const expected = await readFile(photo.file);
  expect(originals[0].byteLength).toBe(expected.byteLength);
  expect(expected.equals(entries[originals[0].path]), photo.title + " embeds the exact original bytes").toBe(true);
}

test("the three-photo picker starts on Blue hour and fits a narrow phone", async ({ page }, info) => {
  await page.goto("/editor");
  const panel = await browse(page);
  await expect.poll(() => panel.locator("img").evaluateAll(images =>
    images.length > 0 && images.every(image => (image as HTMLImageElement).naturalWidth > 0),
  )).toBe(true);
  await expect(panel.getByRole("link", { name: "Source" })).toHaveAttribute("target", "_blank");
  await page.screenshot({ path: info.outputPath("sample-picker.png") });
  await page.setViewportSize({ width: 340, height: 760 });
  await expect(panel).toBeInViewport();
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(340);
  await page.screenshot({ path: info.outputPath("sample-phone.png") });
});

test("each sample saves its original bytes and File starts a fresh edit without losing the first draft", async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/editor");
  await edit(page, await browse(page), photos[0]);
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
  const initial = await exposure.getAttribute("aria-valuenow");
  await exposure.press("ArrowRight");
  await expect(exposure).not.toHaveAttribute("aria-valuenow", initial!);
  const edited = await exposure.getAttribute("aria-valuenow");
  await saved(page);
  await verifyOriginal(page, photos[0]);

  // Previewing a different original and cancelling must keep the exact
  // same document and its undo timeline, even before a recovery round trip.
  const panel = await browseFromFile(page);
  await panel.getByRole("button", { name: "Aurora", exact: true }).click();
  await panel.getByRole("button", { name: "Close samples" }).click();
  await expect(panel).toBeHidden();
  await expect(exposure).toHaveAttribute("aria-valuenow", edited!);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeEnabled();
  await verifyOriginal(page, photos[0]);

  for (const photo of photos.slice(1)) {
    await edit(page, await browseFromFile(page), photo);
    await expect(exposure).toHaveAttribute("aria-valuenow", initial!);
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Redo", exact: true })).toBeDisabled();
    await verifyOriginal(page, photo);
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Continue editing · Blue hour.png", exact: true }).click();
  await expect(exposure).toHaveAttribute("aria-valuenow", edited!);
  await saved(page);
  await verifyOriginal(page, photos[0]);
  expect(errors).toEqual([]);
});

test("offline restart opens Aurora and restores the saved Blue hour original", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium" || process.env.SG_STATIC === "1", "Service worker restart on the web build");
  test.setTimeout(90_000);
  await page.goto("/editor");
  const panel = await browse(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await edit(page, panel, photos[0]);
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await edit(page, await browse(page), photos[2]);
  await verifyOriginal(page, photos[2]);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Continue editing · Blue hour.png", exact: true }).click();
  await saved(page);
  await verifyOriginal(page, photos[0]);
});

test("Mac sample credits stay in the picker and replacement returns to Develop", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("silvergrain:first-light:1", "1");
    localStorage.setItem("silvergrain:interface:1", JSON.stringify("classic"));
    let counter = 0;
    Object.assign(window, {
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener() {} },
      __TAURI_INTERNALS__: {
        transformCallback() { return ++counter; },
        async invoke(command: string, args: { handler: number }) {
          if (command === "plugin:event|listen") return args.handler;
          if (command === "take_opened_files") return [];
          if (command === "viewport_open") throw new Error("No Metal in a browser");
        },
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: { async writeText(url: string) { sessionStorage.setItem("copied-credit", url); } },
    });
  });
  await page.goto("/editor?sample=1");
  await saved(page);
  const workspace = page.locator(".sg-workspace");
  await page.keyboard.press("m");
  await expect(workspace).toHaveAttribute("data-tool", "masks");
  const dialog = await browseFromFile(page);
  await expect(dialog.getByRole("link")).toHaveCount(0);
  await dialog.getByRole("button", { name: /copy source link/i }).click();
  expect(await page.evaluate(() => sessionStorage.getItem("copied-credit"))).toContain("RAW_CANON_5DMARK2_PREPROD.CR2");
  await dialog.getByRole("button", { name: /copy CC BY-NC-SA 4.0 link/i }).click();
  expect(await page.evaluate(() => sessionStorage.getItem("copied-credit"))).toBe("https://creativecommons.org/licenses/by-nc-sa/4.0/");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(workspace).toHaveAttribute("data-tool", "masks");
  await edit(page, await browseFromFile(page), photos[2]);
  await expect(workspace).toHaveAttribute("data-tool", "develop");
  await expect(page.locator("header").getByText("Aurora.jpg", { exact: true })).toBeAttached();
});
