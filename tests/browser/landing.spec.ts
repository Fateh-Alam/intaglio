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
  await expect(footer).toHaveCSS("background-color", "rgb(16, 15, 14)");
  await footer.getByRole("link", { name: "Film library" }).click();
  await expect(page).toHaveURL(/\/#library$/);
  await expect(page.getByRole("heading", { name: "The film library." })).toBeInViewport();
  const back = footer.getByRole("link", { name: "Back to top" });
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(page.locator(".sg-film")).toHaveCSS("background-color", "rgb(11, 11, 12)");
});

test("the photographic test strip can be exposed by keyboard with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/changelog");
  const footer = page.getByRole("contentinfo", { name: "Silvergrain" });
  const light = footer.getByRole("slider", { name: "Print exposure" });
  await light.focus();
  await light.press("Home");
  await expect(light).toHaveValue("0");
  await light.press("ArrowRight");
  await expect(light).toHaveValue("1");
  await footer.getByRole("button", { name: "Expose the print" }).click();
  await expect(light).toHaveValue("100");
  await expect(footer.getByRole("button", { name: "If you're who I think you are, click here." })).toBeVisible();
});

test("Firebird box, live proof, lesson and Mac download are reachable on a narrow screen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 840 });
  await page.goto("/");
  const press = page.locator("#press");
  await press.scrollIntoViewIfNeeded();
  await expect(press.locator(".sg-bx-stage")).toBeAttached({ timeout: 30_000 });
  const box = press.locator(".sg-bx-stage");
  await box.press("ArrowUp");
  await expect(box.locator(".sg-bx-face").last()).toBeVisible();
  await box.press("ArrowDown");
  for (const name of ["Paper", "Cover"]) {
    const group = press.getByRole("group", { name, exact: true });
    const choice = group.getByRole("button", { pressed: false }).first();
    const selected = await choice.getAttribute("aria-label") ?? (await choice.innerText()).trim();
    await choice.click();
    await expect(group.getByRole("button", { name: selected, exact: true })).toHaveAttribute("aria-pressed", "true");
  }
  const search = page.getByRole("searchbox", { name: "Search effects" });
  await search.fill("grunge");
  await page.locator("#sg-effect-proofs").getByRole("button", { name: /Compare .*grunge.* with original/i }).first().click();
  const proof = page.getByRole("dialog");
  await expect(proof.getByRole("slider", { name: "Original photograph" })).toBeEnabled({ timeout: 30_000 });
  await expect(proof.getByText("Read the guide")).toHaveAttribute("href", /guide.*#.+/);
  await expect(proof.getByText("Practise on Firebird")).toHaveAttribute("href", /editor.*lesson=.+/);
  await page.keyboard.press("Escape");
  await expect(proof).toHaveCount(0);
  await expect(page.locator("#mac").getByRole("link", { name: /Download for Mac/ })).toHaveAttribute("href", /\/releases\/download\/v([^/]+)\/Silvergrain_\1_aarch64\.dmg$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
