import { expect, test } from "@playwright/test";

test("the landing film develops on the live engine and the library renders real tiles", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Silvergrain");
  await expect(page.getByRole("link", { name: "Open the darkroom" }).first()).toBeVisible();

  // Scroll into the Light chapter: the photograph is now rendered by the engine.
  const film = page.locator(".sg-film");
  await page.evaluate(() => {
    const element = document.querySelector<HTMLElement>(".sg-film")!;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, element.offsetTop + (2.5 / 12) * (element.offsetHeight - window.innerHeight));
  });
  await expect(film.getByRole("heading", { name: "Shape the light itself." })).toBeVisible();
  const photo = film.locator(".sg-film-photo");
  await expect(photo).toHaveAttribute("data-visible");
  await expect(photo.locator("canvas")).toBeVisible();
  const frame = await photo.screenshot();
  expect(frame.length, "the live engine painted the photograph").toBeGreaterThan(20_000);

  // The library renders tiles on this device as they scroll into view.
  await page.locator("#film-stocks").scrollIntoViewIfNeeded();
  await expect.poll(async () => Number(await page.locator(".sg-library-counter strong").textContent()), { timeout: 30_000 }).toBeGreaterThan(3);
  await expect(page.locator("#film-stocks .sg-tile img").first()).toBeVisible();

  expect(errors).toEqual([]);
});

test.describe("Edgeprint on the first mobile paint", () => {
  test.use({ viewport: { width: 375, height: 667 }, javaScriptEnabled: false });

  test("the wordmark, original photo and darkroom link arrive in the first viewport", async ({ page }) => {
    await page.goto("/");
    const cover = page.locator(".sg-film-hero");
    await expect(page.locator(".edge-header")).toHaveCSS("display", "flex");
    await expect(cover.getByRole("heading", { level: 1 })).toContainText("Silvergrain");
    await expect(cover.locator(".brand-wordmark svg")).toBeInViewport({ ratio: 1 });
    await expect(cover.getByRole("link", { name: /Open the darkroom/ })).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".sg-film-photo img")).toBeInViewport({ ratio: 1 });
  });
});

test("the shared footer links back to the film library and the top of the page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/changelog");
  const footer = page.getByRole("contentinfo", { name: "Silvergrain" });
  await expect(footer).toHaveCSS("background-color", "rgb(239, 232, 220)");
  await footer.getByRole("link", { name: "Film library" }).click();
  await expect(page).toHaveURL(/\/#library$/);
  await expect(page.getByRole("heading", { name: "The film library." })).toBeInViewport();
  const back = footer.getByRole("link", { name: "Back to top" });
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.locator(".sg-film")).toHaveCSS("background-color", "rgb(11, 11, 12)");
});

test("the footer lettering lifts on contact and stays still with reduced motion", async ({ page }) => {
  await page.goto("/changelog");
  const letters = page.locator(".edge-footer-imprint g");
  await expect(letters).toHaveCount("SILVERGRAIN".length);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await letters.nth(1).locator("rect").hover();
  await expect.poll(() => letters.nth(1).locator("path").evaluate(el => el.getAnimations().length)).toBe(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await letters.nth(2).locator("rect").hover();
  expect(await letters.nth(2).locator("path").evaluate(el => el.getAnimations().length)).toBe(0);
});
