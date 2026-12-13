import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

async function openTool(page: Page, tool: "Motion" | "Exposure" | "Film") {
  await page.goto("/editor?sample=1");
  const studio = page.getByRole("button", { name: "Studio", exact: true });
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  if (tool === "Exposure") {
    await page.getByRole("button", { name: "Browse effects" }).click();
    await page.getByRole("button", { name: "Double Exposure", exact: true }).click();
    return;
  }
  test.skip(!(await studio.isVisible()), "Motion Prints and the Film Stock builder are Mac tools.");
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
  await expect(page.getByText("Aurora.jpg", { exact: true })).toBeVisible();
  await page.getByLabel("Blend mode").selectOption("screen");
  await page.getByLabel("Blend area").selectOption("light");
  await page.getByRole("slider", { name: "Move horizontally" }).press("ArrowRight");
  const composite = await png(page);
  expect((await compareRegions(page, base, composite)).outside).toBeGreaterThan(1000);
  await page.getByRole("button", { name: "File", exact: true }).click();
  const saving = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  const archive = await readFile((await (await saving).path())!);
  const files = unzipSync(archive);
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  const linked = manifest.assets.find((asset: { kind: string }) => asset.kind === "exposure");
  expect(files[linked.path].byteLength).toBe(linked.byteLength);
  expect(manifest.document.editorSettingsSnapshot.secondExposure).toMatchObject({ assetId: linked.id, blend: "screen", luminance: 0.5 });
  await page.goto("/editor?reopenStudio=1");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^Open Silvergrain .silvergrain project/ }).click();
  await (await chooser).setFiles({ name: "double.etch", mimeType: "application/zip", buffer: archive });
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Command bar" }).getByRole("textbox");
  await search.fill("double exposure");
  await expect(search).toHaveValue("double exposure");
  await search.press("Enter");
  await expect(page.getByText("Aurora.jpg", { exact: true })).toBeVisible();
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
  await expect(page.getByRole("status").filter({ hasText: "Saved Night Ferry" })).toBeVisible();
  await openTool(page, "Film");
  await page.getByLabel("Saved stocks").selectOption("Night Ferry");
  await expect(page.getByRole("textbox", { name: "Stock name" })).toHaveValue("Night Ferry");
  await expect(page.getByRole("slider", { name: "Shadow grain" })).toHaveAttribute("aria-valuenow", "0");
});
