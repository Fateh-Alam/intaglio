import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

for (const mode of ["classic", "tactile"]) {
  test(`${mode} previews motion styles, changes one layer and restores a project`, async ({ page }, info) => {
    test.setTimeout(145000);
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(mode => localStorage.setItem("silvergrain:interface:1", JSON.stringify(mode)), mode);
    await page.setViewportSize({ width: 1440, height: 940 });
    await page.goto("/editor?sample=1");
    const browse = page.getByRole("button", { name: "Browse effects" });
    await browse.click();
    await page.getByRole("combobox", { name: "Effect category" }).selectOption("Photography");
    const results = page.getByRole("list", { name: "Effect results" });
    const stack = page.getByRole("list", { name: "Creative effect stack" });
    const motion = stack.getByRole("button", { name: "Motion Blur", exact: true });
    await results.getByRole("button", { name: /^Motion Blur / }).click();
    await motion.click();
    const styles = stack.getByRole("group", { name: "Photo styles" });
    await expect(styles.locator("canvas[data-ready]")).toHaveCount(4, { timeout: 30000 });
    await expect(styles).toBeInViewport();
    await expect(page.getByRole("combobox", { name: "Effect category" })).toBeInViewport();
    await styles.getByRole("button", { name: "Rush" }).hover();
    await expect(styles.getByRole("button", { name: "Base" })).toHaveAttribute("aria-pressed", "true");
    await styles.getByRole("button", { name: "Swirl" }).click();
    await expect(stack.getByRole("listitem")).toHaveCount(1);
    await expect(styles.getByRole("button", { name: "Swirl" })).toHaveAttribute("aria-pressed", "true");
    await stack.getByText("Fine tune", { exact: true }).click();
    const spin = stack.getByRole("slider", { name: "Spin", exact: true });
    await expect(spin).toHaveAttribute("aria-valuenow", "1");
    await spin.press("Home");
    await expect(spin).toHaveAttribute("aria-valuenow", "-1");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(spin).toHaveAttribute("aria-valuenow", "1");
    await page.mouse.move(670, 400);
    await styles.scrollIntoViewIfNeeded();
    await expect(styles.locator("canvas[data-ready]")).toHaveCount(4);
    await page.screenshot({ path: info.outputPath("motion.png") });
    await page.getByRole("button", { name: "File", exact: true }).click();
    const save = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
    const project = await save;
    expect(project.suggestedFilename()).toMatch(/\.silvergrain$/);
    const archive = await readFile((await project.path())!);
    const snapshot = JSON.parse(strFromU8(unzipSync(archive)["manifest.json"])).document.editorSettingsSnapshot;
    expect(snapshot.creativeEffects[0].tuning).toEqual([.34, .25, 1, .48]);
    await page.goto("/editor?reopenStyles=1");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /^Open Silvergrain \.silvergrain project/ }).click();
    await (await chooser).setFiles({ name: "motion.silvergrain", mimeType: "application/zip", buffer: archive });
    await browse.click();
    await motion.click();
    await expect(styles.getByRole("button", { name: "Swirl" })).toHaveAttribute("aria-pressed", "true");
    expect(errors).toEqual([]);
  });
}

test("halation, type and exposure additions are reachable from Photography", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/editor?sample=1");
  const browse = page.getByRole("button", { name: "Browse effects" });
  const results = page.getByRole("list", { name: "Effect results" });
  await browse.click();
  await results.getByRole("button", { name: "Halation", exact: true }).click();
  await page.getByRole("button", { name: "Ember", exact: true }).click();
  await expect(page.getByRole("slider", { name: "Halation", exact: true })).toHaveAttribute("aria-valuenow", "1.22");
  await browse.click();
  await results.getByRole("button", { name: "Text", exact: true }).click();
  const textTools = page.getByRole("navigation", { name: "Text workspace" });
  for (const name of ["Imprint", "Cover line", "Field note"]) {
    await textTools.getByRole("button", { name: "Designs" }).click();
    await page.getByRole("button", { name: new RegExp("^Apply " + name) }).click();
    await expect(textTools.getByRole("button", { name: "Layers" })).toHaveAttribute("aria-pressed", "true");
  }
  await page.goto("/editor?sample=1");
  await browse.click();
  await results.getByRole("button", { name: "Double Exposure", exact: true }).click();
  await page.getByRole("button", { name: "Use practice overlay" }).click();
  const blends = page.getByLabel("Blend mode");
  await expect(blends.locator("option")).toHaveCount(9);
  await blends.selectOption("exclusion");
  await expect(blends).toHaveValue("exclusion");
});
