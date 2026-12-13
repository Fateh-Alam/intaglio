import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function load(page: Page) {
  await page.goto("/editor");
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Open Photograph", { exact: true }).click();
  await (await chooser).setFiles("public/parity/native-fixture.png");
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toBeVisible();
}
test("Photo tools saves full-size copies, accepts guides and leaves the original in place", async ({
  page,
}, info) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await load(page);
  await page.getByRole("button", { name: "Photo tools", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Photo tools" });
  const preview = panel.getByLabel("Photo tools preview");
  const pick = panel.getByLabel("Photo tool", { exact: true });
  const save = panel.getByRole("button", { name: "Save copy" });
  await expect(preview).toHaveAttribute("width", "64");
  await expect(save).toBeDisabled();
  const click = async (x: number, y: number) => {
    const b = (await preview.boundingBox())!;
    await page.mouse.click(b.x + x * b.width, b.y + y * b.height);
  };
  await click(0.2, 0.3);
  await click(0.6, 0.5);
  await expect(save).toBeEnabled();
  await pick.selectOption("perspective");
  for (const p of [
    [0.1, 0.1],
    [0.92, 0.17],
    [0.85, 0.9],
    [0.08, 0.9],
  ])
    await click(p[0], p[1]);
  await expect(save).toBeEnabled();
  await pick.selectOption("separate");
  await expect(save).toBeEnabled();
  await pick.selectOption("negative");
  await expect(save).toBeEnabled();
  const getCopy = async (name: string) => {
    const get = page.waitForEvent("download", { timeout: 15000 });
    await panel.getByRole("button", { name }).click();
    const download = await get;
    const bytes = await readFile((await download.path())!);
    expect(bytes.readUInt32BE(16)).toBe(64);
    expect(bytes.readUInt32BE(20)).toBe(48);
    return bytes;
  };
  expect((await getCopy("Save copy"))[24]).toBe(8);
  for (const action of ["blur", "stack", "merge"]) {
    await pick.selectOption(action);
    await expect(save).toBeDisabled();
    await panel.locator("input[type=file]").setInputFiles("public/parity/native-fixture.png");
    await expect(save).toBeEnabled();
  }
  const pq = await getCopy("Save HDR");
  expect(pq[24]).toBe(16);
  expect(pq.includes(Buffer.from("cICP"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByText("native-fixture.png", { exact: false }).first()).toBeAttached();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Photo tools", exact: true }).first().click();
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
  await page.screenshot({ path: info.outputPath("tools-phone.png") });
  expect(errors).toEqual([]);
});
test("foreground and background become an assignable grade mask", async ({ page }) => {
  await load(page);
  await page.getByRole("radio", { name: "Masks", exact: true }).click();
  await page.getByRole("button", { name: "Object mask", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Object mask" });
  const c = dialog.locator("canvas");
  await expect(c).toHaveAttribute("width", "64");
  const b = (await c.boundingBox())!;
  await page.mouse.move(b.x + 15, b.y + 12);
  await page.mouse.down();
  await page.mouse.move(b.x + 35, b.y + 14, { steps: 6 });
  await page.mouse.up();
  await expect(dialog.getByRole("button", { name: "Foreground" })).toHaveAttribute("aria-pressed", "true");
  const background = dialog.getByRole("button", { name: "Background" });
  await background.click();
  await expect(background).toHaveAttribute("aria-pressed", "true");
  await c.click({ position: { x: 60, y: 10 } });
  await dialog.getByRole("button", { name: "Apply mask" }).click();
  await page.getByRole("radio", { name: "Grade", exact: true }).click();
  await page.getByLabel("Selected grade node").selectOption("develop");
  await page.getByLabel("Node mask").selectOption({ index: 1 });
  await page.getByLabel("Selected grade node").selectOption({ index: 3 });
  await page.getByLabel("Grade mixer").selectOption("parallel");
  await expect(page.getByLabel("Grade mixer")).toHaveValue("parallel");
});

test("search for a task from Grade and return to the selected panel", async ({ page }) => {
  await load(page);
  const grade = page.getByRole("radio", { name: "Grade", exact: true });
  await grade.click();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Command bar" }).getByRole("textbox");
  await expect(search).toBeFocused();
  await search.fill("bokeh");
  await search.press("Enter");
  const panel = page.getByRole("dialog", { name: "Photo tools" });
  await expect(panel.getByLabel("Photo tool", { exact: true })).toHaveValue("blur");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(grade).toBeChecked();
});
