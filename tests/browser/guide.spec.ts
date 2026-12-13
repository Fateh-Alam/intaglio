import { expect, test } from "@playwright/test";

test("browse the guide, compare a treatment and follow it without leaving the editor", async ({ page, browserName }) => {
  await page.goto("/guide");
  await expect(page.getByRole("heading", { name: "Your first edit" })).toBeVisible();
  const search = page.getByRole("textbox", { name: "Search guide" });
  await search.fill("ripple");
  await search.press("Enter");
  await expect(page).toHaveURL(/#effect-ripple$/);
  if (browserName === "chromium") {
    const slider = page.getByRole("slider", { name: "Compare original and edit" });
    await expect(slider).toBeVisible({ timeout: 20000 });
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue("46");
  }
  await page.reload();
  await expect(page.getByRole("heading", { name: "Ripple", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Try with sample" }).click();
  const practice = page.getByRole("region", { name: "Guided practice" });
  await expect(practice).toContainText("Ripple · 1/");
  const toolbar = page.locator(".sg-top");
  await expect.poll(() => toolbar.evaluate(bar => bar.scrollHeight - bar.clientHeight)).toBeLessThan(10);
  await practice.getByRole("button", { name: "Open Effects" }).click();
  await expect(page.getByLabel("Search effects and looks")).toBeVisible();
  await practice.getByLabel("Next step").click();
  await expect(practice).toContainText("Ripple · 2/");
  await practice.getByRole("button", { name: /Ripple/ }).click();
  const modal = page.getByRole("dialog", { name: "Silvergrain guide" });
  await expect(modal).toBeVisible();
  await modal.getByLabel("Search guide").fill("brush");
  await modal.getByLabel("Search guide").press("Enter");
  await modal.getByRole("button", { name: "Follow on this photo" }).click();
  await expect(practice).toContainText("Lighten only a face");
  await practice.getByRole("button", { name: "Open Masks" }).click();
  await expect(page.getByText("Adjust part of your photo")).toBeVisible();
  await practice.getByLabel("End practice").click();
  await expect(practice).toHaveCount(0);
  await page.getByRole("button", { name: "Silvergrain guide" }).click();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Search commands" })).toBeVisible();
});

test("phone reader, empty results, Mac-only lesson and browser history", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 });
  await page.goto("/guide#studio-motion");
  await expect(page.getByRole("heading", { name: "Motion Prints" })).toBeVisible();
  const practice = page.getByRole("link", { name: "Try with sample" });
  if (process.env.SG_STATIC === "1") await expect(practice).toHaveAttribute("href", /lesson=studio-motion/);
  else await expect(practice).toHaveCount(0);
  await page.getByRole("button", { name: "Browse & search" }).click();
  const box = page.getByLabel("Search guide");
  await box.fill("zzzzzzzz");
  await expect(page.getByText("0 entries")).toBeVisible();
  await box.fill("crop");
  await page.getByRole("button", { name: /Level a horizon/ }).click();
  await expect(page.getByRole("heading", { name: "Level a horizon and crop" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Motion Prints" })).toBeVisible();
});

test("download the full offline handbook and reach a linked lesson", async ({ page }) => {
  await page.goto("/guide");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download offline handbook/ }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe("Silvergrain-Guide.html");
  const path = await download.path();
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(path, "utf8");
  expect(html).not.toContain("<script");
  await page.setContent(html);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const title = await page.locator("header h1").boundingBox();
    const dial = await page.locator("header .dial").boundingBox();
    expect(title && dial && (title.x + title.width <= dial.x || dial.y + dial.height <= title.y)).toBe(true);
  }
  const contents = page.getByRole("navigation");
  await contents.getByRole("link", { name: "Your first edit" }).click();
  await expect(page.locator("article#first-edit")).toContainText("wheel");
  expect(await page.evaluate(() => [...document.links].every(link =>
    document.getElementById(link.hash.slice(1)) !== null))).toBe(true);
});

test("resume a path, reveal an answer and keep bookmarks across visits", async ({ page }) => {
  await page.goto("/guide");
  await page.getByRole("combobox", { name: "Learning path", exact: true }).selectOption("people");
  await expect(page).toHaveURL(/#people\/exposure$/);
  await page.locator(".sg-question summary").click();
  await expect(page.locator(".sg-question p")).toContainText("doubles");
  await page.getByRole("button", { name: "Save page" }).click();
  await page.getByRole("button", { name: "Mark complete" }).click();
  await page.goto("/guide");
  await page.getByRole("button", { name: /Continue · Brighten/ }).click();
  await expect(page.getByRole("button", { name: "Completed", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Browse guide").selectOption("Saved");
  await expect(page.getByRole("navigation", { name: "Guide contents" }).getByRole("button")).toHaveCount(1);
  await page.getByLabel("Browse guide").selectOption("people");
  await expect(page).toHaveURL(/#people\/histogram$/);
  await expect(page.locator(".sg-question p")).toBeHidden();
});

test("change, reset and inspect sample layers", async ({ page, browserName }) => {
  await page.goto("/guide#look-crystal-cave");
  if (browserName === "webkit" && !(await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2"))))) {
    await expect(page.getByText(/Sample preview unavailable/)).toBeVisible();
    await expect(page.locator(".sg-related button").first()).toBeVisible();
    return;
  }
  const layer = page.getByLabel("Sample layer");
  await layer.selectOption("1");
  const photo = page.locator(".sg-photo img").last();
  const before = await photo.getAttribute("src");
  await page.getByRole("slider", { name: "Opacity" }).press("Home");
  await expect(photo).not.toHaveAttribute("src", before!);
  await page.getByRole("button", { name: "Reset sample" }).click();
  await expect(layer).toHaveValue("0");
  await expect(photo).toHaveAttribute("src", before!);
  await page.locator(".sg-related button").first().click();
  await expect(page).toHaveURL(/#effect-crystallize$/);
  await page.goto("/guide#print");
  await page.locator(".sg-options summary").click();
  await page.getByRole("combobox", { name: "Dither method" }).selectOption("floyd");
  await expect(page.getByRole("slider", { name: "Phase" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Palette" }).selectOption("custom");
  await expect(page.getByLabel("Custom color 1")).toBeVisible();
});

test("a pinned project follows the right panel and only Finish records completion", async ({ page }) => {
  await page.goto("/editor?sample=1&lesson=people%2Fbacklight");
  const practice = page.getByRole("region", { name: "Guided practice" });
  await expect(practice).toContainText("Open Edit");
  for (let i = 0; i < 2; i++) await practice.getByLabel("Next step").click();
  await expect(practice).toContainText("Open Masks");
  for (let i = 0; i < 3; i++) await practice.getByLabel("Next step").click();
  await practice.getByRole("button", { name: "Finish" }).click();
  await page.goto("/guide#backlight");
  await expect(page.getByRole("button", { name: "Completed", exact: true })).toBeVisible();
});
