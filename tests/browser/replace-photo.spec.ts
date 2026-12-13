import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import type { IntaglioContainerManifest } from "../../app/types/document";

test("File → Open photo starts a clean project after an edited double exposure", async ({ page }) => {
  // Firebird has a URL but no uploaded File. Replacing it must still reset the document.
  await page.goto("/editor?sample=1");
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  const file = page.getByRole("button", { name: "File", exact: true });
  await exposure.press("Shift+ArrowRight");
  await expect(exposure).toHaveAttribute("aria-valuenow", "0.5");
  await page.getByRole("button", { name: "Browse effects" }).click();
  await page.getByRole("button", { name: "Double Exposure", exact: true }).click();
  await page.getByRole("button", { name: "Use practice overlay" }).click();
  await expect(page.getByText("Aurora.jpg", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  const command = page.getByRole("dialog", { name: "Command bar" }).getByRole("textbox");
  await command.fill("Create Virtual Copy");
  await command.press("Enter");
  await expect(command).toBeHidden();
  await expect(undo).toBeEnabled();

  const replacement = await readFile("public/samples/blue-hour.png");
  const name = "replacement.png";
  const clean = async () => {
    await expect(page.locator("header").getByText(name, { exact: true })).toBeAttached();
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await expect(exposure).toHaveAttribute("aria-valuenow", "0");
    await expect(page.getByText("Aurora.jpg", { exact: true })).toHaveCount(0);
  };
  await file.click();
  const opening = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: /^Open photo/ }).click();
  await (await opening).setFiles({ name, mimeType: "image/png", buffer: replacement });
  await clean();

  await file.click();
  const saving = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
  const download = await saving;
  expect(download.suggestedFilename()).toMatch(/\.silvergrain$/i);
  const archive = await readFile((await download.path())!);
  const files = unzipSync(archive);
  const { assets, document } = JSON.parse(strFromU8(files["manifest.json"])) as IntaglioContainerManifest;
  expect(document.source).toMatchObject({ originalName: name, width: 420, height: 280 });
  expect(assets.map(asset => asset.kind)).toEqual(["source"]);
  expect(document.assets).toEqual(assets);
  expect(replacement.equals(files[document.source!.path])).toBe(true);
  expect(document.historyIndex).toBe(0);
  expect(document.history).toHaveLength(1);
  expect(document.virtualCopies).toEqual([]);
  expect(document.activeVirtualCopyId).toBeNull();
  for (const state of [document.editorSettingsSnapshot, document.history[0].settings]) {
    expect(state.brightness).toBe(0);
    expect(state.secondExposure ?? null).toBeNull();
    expect(state.compareEnabled).toBe(false);
  }

  // Reopen in a fresh document so a stale in-memory texture cannot hide missing media.
  await page.goto("/editor?reopenReplacement=1");
  const reopening = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /^Open Silvergrain .silvergrain project/ }).click();
  await (await reopening).setFiles({ name: "replacement.etch", mimeType: "application/zip", buffer: archive });
  await clean();
});
