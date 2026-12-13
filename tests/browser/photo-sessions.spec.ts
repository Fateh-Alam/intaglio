import { expect, test, type Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import type { IntaglioDocumentV2 } from "../../app/types/document";

test("retouch, depth, guides and shared frames survive recovery and an independent project", async ({ page }, info) => {
  test.setTimeout(110_000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const file = "public/parity/native-fixture.png";
  const chooser = async (button: Locator) => {
    const opening = page.waitForEvent("filechooser");
    await button.click();
    return opening;
  };
  const download = async (button: Locator) => {
    const saving = page.waitForEvent("download", { timeout: 15000 });
    await button.click();
    return readFile((await (await saving).path())!);
  };
  const openTools = async () => {
    await page.getByRole("button", { name: "Photo tools", exact: true }).click();
    await expect(preview).toHaveAttribute("width", "64");
  };
  const panel = page.getByRole("dialog", { name: "Photo tools" });
  const pick = panel.getByLabel("Photo tool", { exact: true });
  const preview = panel.getByLabel("Photo tools preview");
  const save = panel.getByRole("button", { name: "Save copy" });
  const reset = panel.getByRole("button", { name: "Reset tool" });
  const saved = panel.getByText(/Saved locally/);
  const project = async () => {
    await expect(saved).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "File", exact: true }).click();
    const buffer = await download(page.getByRole("menuitem", { name: /^Save as Project/ }));
    const entries = unzipSync(buffer);
    const { document } = JSON.parse(strFromU8(entries["manifest.json"])) as { document: IntaglioDocumentV2 };
    return { buffer, edits: document.photoTools!.edits, media: Object.keys(entries).filter(k => k.startsWith("assets/photo-tools/")) };
  };
  await page.goto("/editor");
  await (await chooser(page.getByText("Open Photograph", { exact: true }))).setFiles(file);
  await openTools();
  const tap = async (x: number, y: number) => preview.click({ position: { x, y } });
  await tap(12, 8);
  await tap(48, 30);
  const retouched = await download(save);
  await pick.selectOption("perspective");
  for (const [x, y] of [[6, 5], [59, 7], [53, 43], [3, 42]]) await tap(x, y);
  await expect(save).toBeEnabled();
  await pick.selectOption("separate");
  await panel.getByRole("slider", { name: "Base brightness" }).press("ArrowRight");
  await pick.selectOption("negative");
  await tap(6, 8);
  await pick.selectOption("blur");
  await panel.getByLabel("Open depth map").setInputFiles(file);
  await panel.getByLabel("Bokeh shape").selectOption("6");
  const blurred = await download(save);
  const frame = { name: "another.png", mimeType: "image/png", buffer: await readFile(file) };
  for (const tool of ["merge", "stack"]) {
    await pick.selectOption(tool);
    await panel.getByLabel("Additional frames").setInputFiles(frame);
    await expect(save).toBeEnabled();
  }
  const first = await project();
  expect(Object.keys(first.edits)).toHaveLength(7);
  expect(first.edits.separate!.settings.light).toBeGreaterThan(0);
  expect(first.edits.heal!.settings.strokes).toHaveLength(1);
  expect(first.edits.negative!.settings.base).toBeTruthy();
  expect(first.media).toHaveLength(2);
  expect(first.edits.stack!.frames).toEqual(first.edits.merge!.frames);
  for (const recovery of ["draft", "project"]) {
    await page.reload();
    if (recovery === "draft") {
      await page.getByRole("button", { name: "Continue editing · native-fixture.png" }).click();
    } else {
      await (await chooser(page.getByRole("button", { name: /^Open Silvergrain \.silvergrain/ })))
        .setFiles({ name: "retouch.etch", mimeType: "application/zip", buffer: first.buffer });
    }
    await openTools();
    await expect(pick).toHaveValue("stack");
    await expect(panel.getByText("2 · another.png")).toBeVisible();
    await expect(save).toBeEnabled();
    await reset.click();
    await expect(save).toBeDisabled();
    await pick.selectOption("merge");
    await expect(save).toBeEnabled();
    await panel.getByRole("button", { name: "Remove another.png" }).click();
    await expect(save).toBeDisabled();
    await pick.selectOption("perspective");
    await expect(panel.getByText(/Undo corner · 4/)).toBeVisible();
    await pick.selectOption("blur");
    await expect(panel.getByLabel("Bokeh shape")).toHaveValue("6");
    expect(await download(save)).toEqual(blurred);
    await panel.getByRole("button", { name: "Healing & cloning", exact: true }).click();
    await expect(panel.getByRole("button", { name: "Undo stroke" })).toBeEnabled();
    expect(await download(save)).toEqual(retouched);
    if (recovery === "project") {
      await page.setViewportSize({ width: 320, height: 740 });
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.screenshot({ path: info.outputPath("resumed-phone.png") });
      await page.setViewportSize({ width: 1280, height: 820 });
    }
    const after = await project();
    expect(after.media).toHaveLength(1);
    expect(after.media[0]).toMatch(/\.gray8$/);
    expect(after.edits.stack).toBeUndefined();
    expect(after.edits.merge!.frames).toEqual([]);
  }
  expect(errors).toEqual([]);
});
