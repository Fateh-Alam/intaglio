import { expect, test } from "@playwright/test";

for (const mode of ["classic", "tactile"]) {
  test(mode + " sliders keep fine edits and do not record inspecting or cancelling a value", async ({ page }) => {
    await page.addInitScript((interfaceMode) => {
      localStorage.setItem("silvergrain:interface:1", JSON.stringify(interfaceMode));
    }, mode);
    await page.goto("/editor?sample=1");
    const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
    const field = page.getByRole("textbox", { name: "Exposure value", exact: true });
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    await expect(exposure).toHaveAttribute("aria-valuenow", "0");
    await exposure.press("Enter");
    await field.fill("0,123456789 EV");
    await field.press("Enter");
    await expect(exposure).toBeFocused();
    await expect(exposure).toHaveAttribute("aria-valuenow", "0.123456789");
    await expect(undo).toBeEnabled();

    await page.getByRole("button", { name: "Edit Exposure value" }).click();
    await expect(field).toHaveValue("0.123457");
    await field.press("Tab");
    await expect(exposure).toHaveAttribute("aria-valuenow", "0.123456789");
    await exposure.press("Enter");
    await field.fill("2.3.4");
    await field.press("Enter");
    await expect(field).toBeVisible();
    expect(await field.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(false);
    await field.fill("1");
    await field.press("Escape");
    await expect(exposure).toHaveAttribute("aria-valuenow", "0.123456789");
    await undo.click();
    await expect(exposure).toHaveAttribute("aria-valuenow", "0");
    await expect(undo).toBeDisabled();

    await exposure.press("Alt+ArrowRight");
    await expect(exposure).toHaveAttribute("aria-valuetext", "+0.005");
    await exposure.press("PageDown");
    await expect(exposure).toHaveAttribute("aria-valuenow", "-0.495");
    await exposure.press("Backspace");
    await expect(exposure).toHaveAttribute("aria-valuenow", "0");
    const temperature = page.getByRole("slider", { name: "Temperature", exact: true });
    await temperature.press("Alt+ArrowLeft");
    await expect(temperature).toHaveAttribute("aria-valuetext", "-0.1");
    await temperature.press("Enter");
    await page.getByRole("textbox", { name: "Temperature value" }).fill("−12,5");
    await page.keyboard.press("Enter");
    await expect(temperature).toHaveAttribute("aria-valuenow", "-0.125");
  });
}

test("double exposure scale accepts percentages beyond 100", async ({ page }) => {
  await page.goto("/editor?sample=1");
  await page.getByRole("button", { name: "Browse effects" }).click();
  await page.getByRole("button", { name: "Double Exposure", exact: true }).click();
  await page.getByRole("button", { name: "Use practice overlay" }).click();
  const scale = page.getByRole("slider", { name: "Scale", exact: true });
  await scale.press("Enter");
  const field = page.getByRole("textbox", { name: "Scale value", exact: true });
  await field.fill("125.5%");
  await field.press("Enter");
  await expect(scale).toHaveAttribute("aria-valuetext", "125.5%");
  await expect(scale).toHaveAttribute("aria-valuenow", "1.255");
});
