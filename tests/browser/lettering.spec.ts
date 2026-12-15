import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { stickers } from "../../app/editor/text/stickers";
import { posters } from "../../app/editor/text/director";
import { TITLE_CARDS } from "../../app/editor/text/titleModel";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const box = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const open = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem("silvergrain:interface:1", JSON.stringify("tactile")));
  await page.goto("/editor?sample=1");
  await page.getByRole("slider", { name: "Exposure", exact: true }).waitFor();
  await page.keyboard.press("t");
  await expect(page.locator(".sg-type")).toBeVisible();
};
const overlay = (page: Page) => page.locator('canvas[aria-label="Rendered text and watermark overlay"]');
const inkCount = (page: Page) =>
  overlay(page).evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 20) ink++;
    return ink;
  });

test.beforeEach(async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 960 });
});

test("Glitch sheet, on-photo editing, handles, stack, undo, PNG and project portability", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (dialog) => {
    errors.push(dialog.message());
    void dialog.dismiss();
  });
  await open(page);
  await button(page, "Add Firebird sticker").click();
  const target = page.locator(".type-move").first();
  await expect(target).toBeVisible();
  await expect.poll(() => inkCount(page)).toBeGreaterThan(4000);
  await expect
    .poll(() =>
      overlay(page).evaluate((c: HTMLCanvasElement) => {
        const pixels = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let orange = 0;
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i] > 220 && pixels[i + 1] < 150 && pixels[i + 2] < 100 && pixels[i + 3] > 230) orange++;
        return orange;
      }),
    )
    .toBeGreaterThan(1600);
  await page.locator(".type-stage").click({ position: { x: 10, y: 10 } });
  await expect(button(page, "Rotate layer")).toHaveCount(0);
  await expect(target).toBeVisible();
  await target.dblclick();
  await box(page, "Edit on photograph").fill("CANCEL");
  await page.keyboard.press("Escape");
  await expect(box(page, "Layer text")).toHaveValue("FIRE\nBIRD");
  await target.dblclick();
  await box(page, "Edit on photograph").fill("GOOD\nSCNZ");
  await page.keyboard.press("Enter");
  await expect(box(page, "Layer text")).toHaveValue("GOOD\nSCNZ");
  const a = (await target.boundingBox())!;
  const handle = (await button(page, "Resize layer").boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x - 21, handle.y - 17, { steps: 7 });
  await page.mouse.up();
  await expect.poll(async () => (await target.boundingBox())!.width).toBeLessThan(a.width - 10);
  await button(page, "Undo").click();
  await expect.poll(async () => (await target.boundingBox())!.width).toBeCloseTo(a.width, 0);
  await button(page, "Redo").click();
  await button(page, "Rotate layer").press("Shift+ArrowRight");
  await expect(page.locator(".type-target").first()).toHaveAttribute("style", /rotate\(15deg\)/);
  await button(page, "Save to sheet").click();
  await expect(page.locator(".type-saved")).toHaveCount(1);
  await button(page, "Add Noice! sticker").click();
  await box(page, "Rim text").fill("GOOD SCNZ");
  await button(page, "Lock layer").click();
  await expect(page.locator(".type-move")).toHaveCount(1);
  await button(page, "Unlock layer").click();
  await button(page, "Duplicate layer").click();
  await expect(page.locator(".type-move")).toHaveCount(3);
  await button(page, "Delete text layer").click();
  await expect(page.locator(".type-move")).toHaveCount(2);
  const png = page.waitForEvent("download", { timeout: 20000 });
  await button(page, "Sticker PNG").click();
  const bytes = await readFile((await (await png).path())!);
  expect(bytes.toString("ascii", 1, 4)).toBe("PNG");
  expect(bytes.readUInt32BE(16)).toBeGreaterThan(900);
  expect(bytes[25]).toBe(6); // RGBA
  await button(page, "File").click();
  const saving = page.waitForEvent("download", { timeout: 20000 });
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  const archive = await readFile((await (await saving).path())!);
  const saved = JSON.parse(strFromU8(unzipSync(archive)["manifest.json"])).document;
  expect(saved.overlays.titles.layers.at(-1)).toMatchObject({ cut: "seal", rim: "GOOD SCNZ" });
  await page.goto("/editor");
  const openFile = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: /^Open Silvergrain/ })
    .first()
    .click();
  await (await openFile).setFiles({ name: "sticker.silvergrain", mimeType: "application/zip", buffer: archive });
  await page.getByRole("slider", { name: "Exposure", exact: true }).waitFor();
  await page.keyboard.press("t");
  await expect(page.locator(".type-move")).toHaveCount(2);
  await expect(target).toHaveAccessibleName(/GOOD/);
  await button(page, "Undo").click();
  await expect(page.locator(".type-move")).toHaveCount(3);
  await button(page, "Redo").click();
  await expect(page.locator(".type-move")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("all sticker specimens and posters paint, role edits survive layout changes, both interfaces share ink", async ({
  page,
}) => {
  await open(page);
  await expect(page.locator(".type-layouts canvas")).toHaveCount(TITLE_CARDS.length);
  await expect
    .poll(() =>
      page
        .locator(".type-layouts canvas")
        .first()
        .evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(40, 100, 1, 1).data[3]),
    )
    .toBe(255);
  await button(page, "Stickers").click();
  await expect(page.locator(".type-sheet canvas")).toHaveCount(stickers.length);
  await expect
    .poll(() =>
      page.locator(".type-sheet canvas").evaluateAll(
        (list) =>
          list.filter((item) => {
            const c = item as HTMLCanvasElement;
            return !c
              .getContext("2d")!
              .getImageData(0, 0, c.width, c.height)
              .data.some((v, i) => i % 4 === 3 && v > 128);
          }).length,
      ),
    )
    .toBe(0);
  await button(page, "Director’s mode").click();
  await expect(page.locator(".director canvas")).toHaveCount(posters.length);
  await button(page, "Apply Redline poster").click();
  await expect(page.locator(".type-move")).toHaveCount(5);
  await box(page, "Title text").fill("MIDNIGHT");
  await page.getByTestId("title-handle-director-tagline").click();
  await box(page, "Tagline text").fill("One day. One roll.");
  await button(page, "Director’s mode").click();
  await button(page, "Apply Last orbit poster").click();
  await expect(box(page, "Title text")).toHaveValue("MIDNIGHT");
  await expect(page.getByTestId("title-handle-director-tagline")).toHaveAccessibleName(/One day/);
  await button(page, "Frame").click();
  await page.getByRole("switch", { name: "Add watermark" }).click();
  await page.getByRole("switch", { name: "Repeat diagonally" }).click();
  await box(page, "Watermark text").fill("PROOF");
  const count = await inkCount(page);
  await button(page, "Interface · Glitch").click();
  await page.getByRole("menuitemradio", { name: /Deadass/ }).click();
  await expect(button(page, "Interface · Deadass")).toBeVisible();
  await expect(page.locator(".type-move")).toHaveCount(5);
  expect(count).toBeGreaterThan(5000);
  await expect.poll(() => inkCount(page)).toBeGreaterThan(5000);
});

test("SRT timing preview hides type in gaps, round trips Unicode and opens video export", async ({ page }) => {
  await open(page);
  await button(page, "Subtitles").click();
  const srt = "1\n00:00:00,000 --> 00:00:00,350\nDaymn!\n\n2\n00:00:01,900 --> 00:00:03,000\nلاہور\n";
  await page
    .getByLabel("Import SRT", { exact: true })
    .setInputFiles({ name: "dialogue.srt", mimeType: "application/x-subrip", buffer: Buffer.from(srt) });
  await expect(box(page, "Subtitle text")).toHaveValue("Daymn!");
  await expect.poll(() => inkCount(page)).toBeGreaterThan(30);
  await button(page, "Preview track").click();
  await expect.poll(() => inkCount(page), { timeout: 1800, intervals: [80] }).toBe(0);
  await expect.poll(() => inkCount(page), { timeout: 2400, intervals: [100] }).toBeGreaterThan(30);
  if (await button(page, "Stop preview").isVisible()) await button(page, "Stop preview").click();
  await page.locator(".sub-list button").nth(1).click();
  await expect(box(page, "Subtitle text")).toHaveValue("لاہور");
  const download = page.waitForEvent("download", { timeout: 15000 });
  await button(page, "Save SRT").click();
  expect(await readFile((await (await download).path())!, "utf-8")).toBe(srt);
  await button(page, "Export video…").click();
  await expect(page.getByRole("dialog", { name: "Export video" })).toContainText("timed subtitles");
  await expect(page.getByRole("radio", { name: "3 s", exact: true })).toBeVisible();
});

test("small screen reduced motion keeps every text pane reachable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("silvergrain:interface:1", JSON.stringify("tactile")));
  await page.goto("/editor?sample=1");
  await button(page, "Continue anyway").click();
  await expect(page.getByRole("dialog", { name: "Roomier on a bigger screen" })).toHaveCount(0);
  await button(page, "More tools").click();
  await page.getByRole("menuitem", { name: "Text", exact: true }).click();
  await button(page, "Stickers").click();
  await button(page, "Add JIO sticker").click();
  await expect(page.locator(".type-burst")).toHaveCount(0);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 812 });
    for (const name of ["Designs", "Stickers", "Director’s mode", "Subtitles", "Frame", "Layers"]) {
      await button(page, name).click();
      const panel = page.locator(".type-scroll");
      await expect(panel).toBeInViewport();
      expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(1);
    }
    for (const name of ["Shape", "Ink", "Place", "Looks", "Type"]) {
      await page.getByLabel("Layer controls").getByRole("button", { name, exact: true }).click();
      expect(
        await page.locator(".type-scroll").evaluate((el) => el.scrollWidth - el.clientWidth),
        name,
      ).toBeLessThanOrEqual(1);
    }
  }
});

test("remix keeps the layer and wording, uploaded lettering survives a project round trip", async ({ page }) => {
  await open(page);
  await button(page, "Add text").click();
  await box(page, "Layer text").fill("SILVERGRAIN");
  await button(page, "Stickers").click();
  await page.getByRole("switch", { name: "Use my words" }).click();
  await button(page, "Apply #glitch style").click();
  await expect(page.locator(".type-move")).toHaveCount(1);
  await expect(box(page, "Layer text")).toHaveValue("SILVERGRAIN");
  await button(page, "Ink").click();
  await expect(button(page, "Glitch")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Type").click();
  await page.getByLabel("Upload font", { exact: true }).setInputFiles("app/fonts/Edgeprint.woff2");
  await expect(button(page, "Edgeprint.woff2")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => inkCount(page)).toBeGreaterThan(500);
  await button(page, "File").click();
  const saving = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  const archive = await readFile((await (await saving).path())!);
  const files = unzipSync(archive);
  const path = Object.keys(files).find((k) => k.startsWith("assets/fonts/") && k.endsWith(".woff2"));
  expect(path).toBeTruthy();
  expect(Buffer.from(files[path!])).toEqual(await readFile("app/fonts/Edgeprint.woff2"));
  await page.goto("/editor");
  const openFile = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: /^Open Silvergrain/ })
    .first()
    .click();
  await (await openFile).setFiles({ name: "remix.silvergrain", mimeType: "application/zip", buffer: archive });
  await page.getByRole("slider", { name: "Exposure", exact: true }).waitFor();
  await page.keyboard.press("t");
  await expect(button(page, "Edgeprint.woff2")).toHaveAttribute("aria-pressed", "true");
  await expect(box(page, "Layer text")).toHaveValue("SILVERGRAIN");
  await expect.poll(() => inkCount(page)).toBeGreaterThan(500);
});
