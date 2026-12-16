import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

for (const mode of ["classic", "tactile"]) {
  test(mode + " carries history paint through Darkroom, Recipe Press and an editable project", async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(style => localStorage.setItem("silvergrain:interface:1", JSON.stringify(style)), mode);
    await page.setViewportSize({ width: 1440, height: 940 });
    await page.goto("/editor?sample=1");

    // Make a genuine history step so the source is the first Firebird image.
    const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
    await exposure.press("Enter");
    const field = page.getByRole("textbox", { name: "Exposure value", exact: true });
    await field.fill("0.7");
    await field.press("Enter");
    await expect(exposure).toHaveAttribute("aria-valuenow", "0.7");
    const file = page.getByRole("button", { name: "File", exact: true });
    await file.click();
    await page.getByRole("menuitem", { name: /^After Hours/ }).click();
    const dialog = page.locator(".ah-dialog");
    const time = dialog.locator(".ah-time");
    const paint = time.locator(".tb-paint");
    const alpha = () => paint.evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext("2d")!.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data[3]);

    await expect(dialog).toHaveAttribute("data-mode", mode);
    await expect(time.getByText("Time Machine", { exact: true })).toBeVisible();
    await expect(paint).toHaveAttribute("data-ready", "true", { timeout: 40_000 });
    const first = time.getByRole("group", { name: "Paint source" }).getByRole("button").first();
    await first.hover();
    await page.mouse.down();
    await expect(time.locator(".tb-proof")).toBeVisible({ timeout: 25_000 });
    await page.mouse.up();
    await expect(time.locator(".tb-proof")).toBeHidden();

    await page.keyboard.press("f");
    await expect(time.getByRole("button", { name: "Exit Darkroom" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(time.getByRole("button", { name: "Enter Darkroom" })).toBeVisible();
    await expect(paint).toHaveAttribute("data-ready", "true");
    expect(await alpha()).toBe(0);
    const bounds = (await paint.boundingBox())!;
    const center = bounds.y + bounds.height / 2;
    await page.mouse.move(bounds.x + bounds.width * .23, center);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * .77, center, { steps: 10 });
    await page.mouse.up();
    await expect.poll(alpha).toBe(255);
    await expect(time).toHaveAttribute("data-dirty", "true");
    await time.getByRole("button", { name: "Undo brush stroke" }).click();
    await expect.poll(alpha).toBe(0);
    await expect(time).toHaveAttribute("data-dirty", "false");
    await time.getByRole("button", { name: "Redo brush stroke" }).click();
    await expect.poll(alpha, { timeout: 25_000 }).toBe(255);

    await time.getByRole("button", { name: "Recipe Press" }).click();
    const press = dialog.getByRole("region", { name: "Recipe Press" });
    await expect(press.locator(".sg-bx-stage")).toBeVisible({ timeout: 25_000 });
    await press.getByRole("button", { name: "Turn the box" }).click();
    await dialog.getByRole("button", { name: "Time Brush", exact: true }).click();
    await expect(paint).toBeVisible();
    expect(await alpha()).toBe(255);
    await time.getByRole("button", { name: "Apply Time Brush" }).click();
    await expect(dialog).toBeHidden({ timeout: 45_000 });
    await expect(exposure).toHaveAttribute("aria-valuenow", "0.7");

    if (mode === "classic") {
      // A shelf download should change the global grade without erasing the
      // Time Brush exposure. Only the empty catalogue response is simulated.
      await page.route("**/api/editions", route => route.fulfill({ json: { items: [], before: null } }));
      await file.click();
      await page.getByRole("menuitem", { name: /^After Hours/ }).click();
      await dialog.getByRole("button", { name: "Recipe Shelf", exact: true }).click();
      const download = page.waitForEvent("download");
      await dialog.getByRole("button", { name: "Save sample .slvr" }).click();
      const bytes = await readFile((await (await download).path())!);
      await dialog.getByRole("button", { name: "Close After Hours" }).click();
      await file.click();
      const picker = page.waitForEvent("filechooser");
      await page.getByRole("menuitem", { name: "Apply .slvr look…" }).click();
      await (await picker).setFiles({ name: "Blue Shift.slvr", mimeType: "application/zip", buffer: bytes });
      await expect(exposure).toHaveAttribute("aria-valuenow", "0");
    }

    // The brush should live independently inside the archive, with the
    // source and existing global grade still available for future edits.
    await file.click();
    const saving = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: /^Save as Project/ }).click();
    const archive = unzipSync(await readFile((await (await saving).path())!));
    const manifest = JSON.parse(strFromU8(archive["manifest.json"]));
    if (mode === "classic") expect(manifest.document.recipeBox.design.title).toBe("Blue Shift");
    const paintAsset = manifest.assets.find((asset: { kind: string }) => asset.kind === "exposure");
    expect(archive[paintAsset.path].byteLength).toBe(paintAsset.byteLength);
    expect(manifest.document.editorSettingsSnapshot.secondExposure).toMatchObject({
      assetId: paintAsset.id, name: "Time Brush.png", blend: "normal", opacity: 1,
    });
    expect(errors).toEqual([]);
  });
}
