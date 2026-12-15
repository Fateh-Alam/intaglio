import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1440, height: 940 } });

async function openPlayground(page: Page, mode: "classic" | "tactile") {
  await page.addInitScript(value => {
    localStorage.setItem("silvergrain:interface:1", JSON.stringify(value));
  }, mode);
  await page.goto("/editor?sample=1");
  await page.getByRole("button", { name: "Browse effects", exact: true }).click();
  const game = page.getByRole("group", { name: "Playground", exact: true });
  const action = (name: string) => game.getByRole("button", { name, exact: true });
  const roll = action("Playground · Roll a look");
  await expect(roll).toBeEnabled();
  return { game, roll, action, status: game.getByRole("status") };
}

for (const mode of ["classic", "tactile"] as const) {
  test(mode + " Playground blocks hidden rolls and replacements, preserving the visible stack", async ({ page }) => {
    const { game, roll, action, status } = await openPlayground(page, mode);
    const before = page.getByRole("button", { name: "Show before", exact: true });
    const leave = page.getByRole("button", { name: "Showing before", exact: true });
    const stack = page.getByRole("list", { name: "Creative effect stack" });
    await before.click();
    await expect(roll).toBeDisabled();
    await expect(status).toHaveText("Turn off Before to preview a look.");
    await leave.click();
    await roll.click();
    await action("Apply look").click();
    await expect(stack).toBeVisible();
    const initial = await stack.locator("button[aria-expanded]").allTextContents();

    await page.getByRole("radio", { name: "Studio looks", exact: true }).click();
    await roll.click();
    const proposal = await status.innerText();
    const replace = action("Replace effects");
    await expect(replace).toBeEnabled();
    await before.click();
    await expect(action("Try another Playground look")).toBeDisabled();
    await expect(replace).toBeDisabled();
    await expect(game.getByText("Turn off Before to preview a look.")).toBeVisible();
    await leave.click();
    await expect(status).toHaveText(proposal);
    await expect(replace).toBeEnabled();

    await before.click();
    await action("Cancel").click();
    await expect(roll).toBeDisabled();
    await expect(stack.locator("button[aria-expanded]")).toHaveText(initial);
    await leave.click();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(stack).toHaveCount(0);
  });
}

test("Deadass Playground waits for crop and allows a partial Before split", async ({ page }) => {
  const { roll, action, status } = await openPlayground(page, "classic");
  await page.getByRole("button", { name: "Crop & Straighten", exact: true }).click();
  await expect(roll).toBeDisabled();
  await expect(status).toHaveText("Apply or cancel the crop to preview a look.");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await roll.click();
  await page.getByRole("button", { name: "Before / after split", exact: true }).click();
  const apply = action("Apply look");
  await expect(apply).toBeEnabled();
  const divider = page.getByRole("slider", { name: "Before and after divider" });
  const frame = (await page.getByTestId("photo-frame").boundingBox())!;
  await divider.hover();
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width + 4, frame.y + frame.height / 2);
  await page.mouse.up();
  await expect(apply).toBeDisabled();
  await expect(status).toHaveText("Move the divider left to preview a look.");
  await divider.press("ArrowLeft");
  await expect(apply).toBeEnabled();
  await action("Cancel").click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
});
