import { test, expect } from "@playwright/test";

const effects = [
  "Bloom", "Chromatic Aberration", "Motion Blur", "Glow", "Retrolux", "Vintage",
  "Black & White", "HDR Scape", "Drama", "Noir", "Grunge", "Studio Frame",
];

test("Photography groups twelve stack effects and four editor destinations", async ({ page }, info) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto("/editor?sample=1");
  const browse = page.getByRole("button", { name: "Browse effects" });
  const category = page.getByRole("combobox", { name: "Effect category" });
  const results = page.getByRole("list", { name: "Effect results" });
  await browse.click();
  await category.selectOption("Photography");
  await expect(results.getByRole("listitem")).toHaveCount(12);
  for (const name of ["Film", "Halation", "Double Exposure", "Text"])
    await expect(results.getByRole("button", { name, exact: true })).toBeVisible();
  for (const name of effects)
    await expect(results.getByRole("button", { name: "Preview " + name, exact: true })).toHaveCount(1);

  const query = page.getByRole("searchbox", { name: "Search effects and looks" });
  for (const [term, title] of [["frames", "Studio Frame"], ["black and white", "Black & White"]]) {
    await query.fill(term);
    await expect(results.getByRole("button", { name: "Preview " + title })).toBeVisible();
  }
  await query.fill("");
  const stack = page.getByRole("list", { name: "Creative effect stack" });
  for (const name of effects) {
    const button = results.getByRole("button", { name: new RegExp("^" + name + " ") });
    await button.scrollIntoViewIfNeeded();
    await expect(button.locator("img")).toBeVisible();
    await button.click();
    await expect(stack).toContainText(name);
    if (name === "Glow") {
      await stack.getByRole("button", { name, exact: true }).click();
      await expect(stack.getByRole("slider", { name: "Diffusion" })).toBeVisible();
      await page.mouse.move(670, 400);
      await page.screenshot({ path: info.outputPath("photography.png") });
    }
    await stack.getByRole("button", { name: "Remove " + name, exact: true }).click();
    await expect(stack).toHaveCount(0);
  }
  await results.getByRole("button", { name: "Film", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Film stocks" })).toBeChecked();
  await browse.click();
  await results.getByRole("button", { name: "Halation", exact: true }).click();
  await expect(page.getByRole("slider", { name: "Halation", exact: true })).toBeVisible();
  await browse.click();
  await results.getByRole("button", { name: "Text", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Apply Opening title/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a Darkroom look opens as editable Photography layers", async ({ page }) => {
  await page.goto("/editor?sample=1");
  await page.getByRole("button", { name: "Browse effects" }).click();
  await page.getByRole("radio", { name: "Studio looks", exact: true }).click();
  await page.getByRole("combobox", { name: "Effect category" }).selectOption("Darkroom");
  const results = page.getByRole("list", { name: "Effect results" });
  await expect(results.getByRole("listitem")).toHaveCount(8);
  await results.getByRole("button", { name: /^Carbon Print / }).click();
  const stack = page.getByRole("list", { name: "Creative effect stack" });
  await expect(stack.getByRole("listitem")).toHaveCount(4);
  await stack.getByRole("button", { name: "Black & White", exact: true }).click();
  await expect(stack.getByRole("button", { name: "Red", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(stack.getByRole("slider", { name: "Opacity", exact: true })).toHaveAttribute("aria-valuenow", "0.93");
});
