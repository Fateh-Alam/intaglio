import { expect, test } from "@playwright/test";
import { entries, drafts } from "../../docs/journal.json";

test("the Journal keeps drafts out of the page and opens linked notes on phones", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const response = await page.goto("/changelog#first-frame");
  const html = await response!.text();
  const pending: ReadonlyArray<{ title: string }> = drafts;
  for (const draft of pending) expect(html).not.toContain(draft.title);
  const notes = page.locator("main details");
  await expect(notes).toHaveCount(entries.length);
  await expect(page.locator("#first-frame ul")).toBeVisible();
  await expect(page.locator("#first-frame")).toBeInViewport();
  await expect(page.locator("#first-frame time")).toHaveAttribute("datetime", "2025-12-03");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("link", { name: /November 2026/ }).click();
  await expect(page.locator("#month-2026-11 h2")).toBeInViewport();
});

test("searches notes and combines area, change and release filters", async ({ page }) => {
  await page.goto("/changelog");
  const search = page.getByRole("searchbox", { name: "Search the Journal" });
  const notes = page.locator("main details");
  await page.getByRole("combobox", { name: "Area" }).selectOption("Mac");
  await page.getByRole("combobox", { name: "Change type" }).selectOption("Prerelease");
  await search.fill("November 2026");
  await expect(notes).toHaveCount(2);
  for (const version of ["1.0.0-rc.1", "1.0.0-rc.2"]) {
    await expect(page.getByRole("link", { name: "View v" + version + " on GitHub" }))
      .toHaveAttribute("href", "https://github.com/Fateh-Alam/intaglio/releases/tag/v" + version);
  }
  await search.fill("v1.0.0-rc.9");
  await expect(page.getByText("No entries match", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(notes).toHaveCount(entries.length);
  await search.fill(".ormond");
  await expect(page.locator("#ormond ul")).toBeVisible();
  await page.locator('#ormond a[href="#ormond"]').click();
  await expect(page).toHaveURL(/changelog#ormond$/);
  await expect(page.locator("#ormond ul")).toBeVisible();
  await expect(page.locator("#ormond")).toBeInViewport();
});

test.describe("with JavaScript disabled", () => {
  test.use({ javaScriptEnabled: false });

  test("the history, disclosures and source links still work", async ({ page }) => {
    await page.goto("/changelog");
    await expect(page.locator("main details")).toHaveCount(entries.length);
    const note = page.locator("#mac-rc-1");
    await note.locator("summary").click();
    await expect(note.locator("ul")).toBeVisible();
    await expect(note.locator('a[href$="/commit/1b45d1d37b9b"]')).toBeVisible();
  });
});
