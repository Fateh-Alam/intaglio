import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

async function openTool(page: Page, tool: "Motion" | "Exposure" | "Film") {
  await page.goto("/editor?sample=1");
  const studio = page.getByRole("button", { name: "Studio", exact: true });
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  test.skip(!(await studio.isVisible()), "Creative Studio is enabled in the Mac build.");
  await studio.click();
  await page.getByRole("radio", { name: tool, exact: true }).click();
}

async function png(page: Page) {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("button", { name: "PNG", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Single" }).click();
  const bytes = await readFile((await (await download).path())!);
  await page.keyboard.press("Escape");
  return bytes.toString("base64");
}

async function compareRegions(page: Page, a: string, b: string) {
  return page.evaluate(async (sources) => {
    const [first, second] = await Promise.all(sources.map(async (source) => {
      const bitmap = await createImageBitmap(await (await fetch("data:image/png;base64," + source)).blob());
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 160;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0, 160, 160);
      bitmap.close();
      return context.getImageData(0, 0, 160, 160).data;
    }));
    let inside = 0;
    let outside = 0;
    for (let y = 0; y < 160; y++) {
      for (let x = 0; x < 160; x++) {
        const index = (x + y * 160) * 4;
        const difference = Math.abs(first[index] - second[index]) + Math.abs(first[index + 1] - second[index + 1]) + Math.abs(first[index + 2] - second[index + 2]);
        if (x > 23 && x < 57 && y > 72 && y < 90) inside += difference;
        if (x > 90 || y < 40 || y > 120) outside += difference;
      }
    }
    return { inside, outside };
  }, [a, b]);
}

async function waterMotion(page: Page, firstFrame: Buffer, secondFrame: Buffer) {
  return page.evaluate(async (sources) => {
    const [before, after] = await Promise.all(sources.map(async (source) => {
      const bitmap = await createImageBitmap(await (await fetch("data:image/png;base64," + source)).blob());
      const canvas = document.createElement("canvas");
      canvas.width = 180;
      canvas.height = 105;
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return context.getImageData(10, 10, 160, 51).data;
    }));
    let visiblyChanged = 0;
    for (let pixel = 0; pixel < before.length; pixel += 4) {
      if (Math.abs(before[pixel] - after[pixel]) > 12) visiblyChanged++;
    }
    return visiblyChanged / (before.length / 4);
  }, [firstFrame.toString("base64"), secondFrame.toString("base64")]);
}

test("the spectrum introduction leads into the practice photo and detailed guide", async ({ page }, info) => {
  test.setTimeout(105_000);
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/editor/");
  const opener = page.getByText("Etch walkthrough", { exact: true });
  await expect(page.getByRole("button", { name: /sample photograph/i })).toBeAttached();
  test.skip(!(await opener.count()), "Creative Studio is enabled in the Mac build.");
  const intro = page.getByRole("dialog");
  await expect(intro.getByRole("heading", { name: "Etch", exact: true })).toBeVisible();
  await expect(intro).toBeVisible();
  const water = intro.getByTestId("onboarding-water");
  await expect(water.locator("canvas[data-live]")).toBeAttached();
  const firstFrame = await water.screenshot();
  await expect.poll(async () => waterMotion(page, firstFrame, await water.screenshot()), { timeout: 25_000 })
    .toBeGreaterThan(0.022);
  const film = intro.getByRole("slider", { name: "Film transport" });
  await film.press("Space");
  await expect(film).toHaveAttribute("aria-valuetext", "Etch");
  await intro.screenshot({ path: info.outputPath("black-water.png") });
  await water.hover();
  await page.mouse.wheel(-75, 0);
  await expect(film).toHaveAttribute("aria-valuetext", "Library");
  await intro.getByText("Library notes", { exact: true }).click();
  await expect(intro.getByText(/Reference a folder of RAW/)).toBeVisible();
  await film.press("Home");
  await expect(film).toHaveAttribute("aria-valuetext", "Etch");
  await page.mouse.move(560, 290);
  await page.mouse.down();
  await page.mouse.move(440, 292, { steps: 7 });
  await page.mouse.up();
  await expect(film).toHaveAttribute("aria-valuetext", "Library");
  await film.press("Home");
  await expect(film).toHaveAttribute("aria-valuetext", "Etch");
  const bounds = (await film.boundingBox())!;
  const centerX = bounds.x + bounds.width * 0.5;
  const centerY = bounds.y + bounds.height * 0.5;
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX - 135, centerY, { steps: 8 });
  await page.mouse.up();
  await expect(intro.getByRole("heading", { name: "From folder to photograph" })).toBeVisible();
  for (const title of ["Read the whole photograph", "Give an edit a boundary", "Shape how color relates", "Give the frame a new behavior", "Make the final frame"]) {
    await film.press("ArrowRight");
    await expect(intro.getByRole("heading", { name: title })).toBeVisible();
  }
  await film.press("ArrowLeft");
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX, centerY - 68, { steps: 7 });
  await page.mouse.up();
  await expect(page.getByText("Stillwater Lift Bridge", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Read the tutorial" }).click();
  await expect(page.getByRole("heading", { name: "Paint the motion" })).toBeVisible();
  await page.getByRole("button", { name: "Film Stock", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Shape the grain response" })).toBeVisible();
});

test("the oil outlines join and split again", async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 730 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const start = Date.UTC(2026, 0, 1);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.goto("/editor/");
  test.skip(!(await page.getByText("Etch walkthrough", { exact: true }).count()), "Creative Studio is enabled in the Mac build.");
  const water = page.getByTestId("onboarding-water");
  await expect(water).toBeVisible();

  const measureNeck = async () => {
    const frame = await water.screenshot();
    return page.evaluate(async (base64) => {
      const bitmap = await createImageBitmap(await (await fetch("data:image/png;base64," + base64)).blob());
      const canvas = document.createElement("canvas");
      canvas.width = 1120;
      canvas.height = 730;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const brightestRed = (x: number, y: number, width: number, height: number) => {
        const rgba = ctx.getImageData(x, y, width, height).data;
        let peak = 0;
        for (let offset = 0; offset < rgba.length; offset += 4) peak = Math.max(peak, rgba[offset]);
        return peak;
      };
      return {
        upper: brightestRed(545, 100, 40, 132),
        interior: brightestRed(550, 176, 20, 60),
        lower: brightestRed(545, 235, 40, 125),
      };
    }, frame.toString("base64"));
  };

  await page.clock.fastForward(200);
  await expect(water.locator("canvas[data-live]")).toBeAttached();
  const separate = await measureNeck();
  await page.clock.fastForward(5100);
  const joined = await measureNeck();
  await page.clock.fastForward(7600);
  const split = await measureNeck();

  // Where there was black water, the upper and lower edges of the neck
  // should be visible with a dark, uninterrupted oil surface between them.
  const openWater = Math.max(separate.upper, split.upper);
  expect(openWater).toBeLessThan(21);
  expect(joined.upper).toBeGreaterThan(openWater + 4);
  expect(joined.lower).toBeGreaterThan(35);
  expect(joined.interior).toBeLessThan(12);
});

test("the moving water keeps its reduced-motion state if WebGL is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type === "webgl" || type === "webgl2" ? null : Reflect.apply(getContext, this, [type, options]);
    } as typeof getContext;
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/editor/");
  test.skip(!(await page.getByText("Etch walkthrough", { exact: true }).count()), "Creative Studio is enabled in the Mac build.");
  const water = page.getByTestId("onboarding-water");
  const drop = water.locator(".etch-oil-fallback").first();
  await expect(drop).toBeVisible();
  const initial = await drop.evaluate((node) => getComputedStyle(node).transform);
  await expect.poll(() => drop.evaluate((node) => getComputedStyle(node).transform)).not.toBe(initial);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(drop).toHaveCSS("animation-name", "none");
  const firstFrame = await water.screenshot();
  await page.waitForTimeout(300);
  expect(await waterMotion(page, firstFrame, await water.screenshot())).toBe(0);
});

test("Motion Prints changes pixels inside its brush and exports a movie", async ({ page }, info) => {
  test.setTimeout(200_000);
  await page.setViewportSize({ width: 1380, height: 900 });
  await openTool(page, "Motion");
  await page.getByRole("button", { name: "Paint motion" }).click();
  const brush = page.getByTestId("mask-brush-surface");
  await expect(brush).toBeVisible();
  const area = (await brush.boundingBox())!;
  await page.mouse.move(area.x + area.width * 0.17, area.y + area.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.35, area.y + area.height * 0.5, { steps: 12 });
  await page.mouse.up();

  const phase = page.getByRole("slider", { name: "Phase" });
  await page.getByRole("slider", { name: "Strength" }).press("End");
  const first = await png(page);
  for (let i = 0; i < 6; i++) await phase.press("Shift+ArrowRight");
  const second = await png(page);
  const diff = await compareRegions(page, first, second);
  expect(diff.inside).toBeGreaterThan(400);
  expect(diff.outside).toBeLessThan(10);

  await page.getByRole("button", { name: "Preview loop" }).click();
  await expect(page.getByRole("button", { name: "Stop preview" })).toBeVisible();
  await page.getByRole("button", { name: "Export MP4", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Export video" });
  await dialog.getByRole("radio", { name: "3 s" }).click();
  await dialog.getByRole("radio", { name: "720p" }).click();
  await dialog.getByRole("radio", { name: "24 fps" }).click();
  await expect(dialog.getByRole("button", { name: "Export MP4" })).toBeEnabled();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export MP4" }).click();
  await (await download).saveAs(info.outputPath("motion-print.mp4"));
});

test("second exposure survives save and reopen with its source and controls", async ({ page }) => {
  test.setTimeout(90_000);
  await openTool(page, "Exposure");
  const base = await png(page);
  await page.getByRole("button", { name: "Use practice overlay" }).click();
  await expect(page.getByText("Stillwater Lift Bridge.jpg", { exact: true })).toBeVisible();
  await page.getByLabel("Blend mode").selectOption("screen");
  await page.getByLabel("Blend area").selectOption("light");
  await page.getByRole("slider", { name: "Move horizontally" }).press("ArrowRight");
  const composite = await png(page);
  expect((await compareRegions(page, base, composite)).outside).toBeGreaterThan(1000);
  await page.getByRole("button", { name: "File", exact: true }).click();
  const saving = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^Save project/ }).click();
  const archive = await readFile((await (await saving).path())!);
  const files = unzipSync(archive);
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  const linked = manifest.assets.find((asset: { kind: string }) => asset.kind === "exposure");
  expect(files[linked.path].byteLength).toBe(linked.byteLength);
  expect(manifest.document.editorSettingsSnapshot.secondExposure).toMatchObject({ assetId: linked.id, blend: "screen", luminance: 0.5 });
  await page.goto("/editor?reopenStudio=1");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^Open Etch .etch project/ }).click();
  await (await chooser).setFiles({ name: "double.etch", mimeType: "application/zip", buffer: archive });
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await page.getByRole("radio", { name: "Exposure", exact: true }).click();
  await expect(page.getByText("Stillwater Lift Bridge.jpg", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Blend mode")).toHaveValue("screen");
  await expect(page.getByLabel("Blend area")).toHaveValue("light");
  const reopened = await png(page);
  const diff = await compareRegions(page, composite, reopened);
  expect(diff.outside + diff.inside).toBeLessThan(10);
});

test("a named film stock restores its tone response in a fresh editor", async ({ page }) => {
  await openTool(page, "Film");
  await page.getByRole("button", { name: "Create a stock" }).click();
  await page.getByRole("textbox", { name: "Stock name" }).fill("Night Ferry");
  await page.getByRole("slider", { name: "Shadow grain" }).press("Home");
  await page.getByRole("button", { name: "Save stock" }).click();
  await expect(page.getByRole("status")).toContainText("Saved Night Ferry");
  await openTool(page, "Film");
  await page.getByLabel("Saved stocks").selectOption("Night Ferry");
  await expect(page.getByRole("textbox", { name: "Stock name" })).toHaveValue("Night Ferry");
  await expect(page.getByRole("slider", { name: "Shadow grain" })).toHaveAttribute("aria-valuenow", "0");
});
