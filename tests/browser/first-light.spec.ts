import { expect, test, type Page } from "@playwright/test";

/** Mean absolute difference between two frames of the live engine canvas. */
async function engineFrame(page: Page): Promise<number[]> {
  return page.getByTestId("first-light-engine").evaluate((canvas: HTMLCanvasElement) => {
    const copy = document.createElement("canvas");
    copy.width = 64; copy.height = 80;
    const context = copy.getContext("2d")!;
    context.drawImage(canvas, 0, 0, 64, 80);
    return Array.from(context.getImageData(0, 0, 64, 80).data);
  });
}

// These tests are about the first visit, so start with nothing remembered.
test.use({ storageState: { cookies: [], origins: [] } });

const difference = (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0) / a.length;

test("first light opens once, runs the real engine through every chapter and proves it stayed local", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/editor/");
  const intro = page.getByRole("dialog", { name: "Silvergrain introduction" });
  await expect(intro).toBeVisible();
  await expect(page.getByTestId("first-light-grains")).toBeVisible();

  // Typing must never press a button: the space bar used to activate Skip.
  await page.keyboard.type("hello there");
  await expect(intro).toBeVisible();

  await intro.getByRole("button", { name: /Develop the photograph/ }).click();
  await expect(intro.getByRole("heading", { name: "Shape the light itself." })).toBeVisible();
  const engine = page.getByTestId("first-light-engine");
  await expect(engine).toBeVisible({ timeout: 15_000 });
  const before = await engineFrame(page);
  await page.waitForTimeout(1200);
  expect(difference(before, await engineFrame(page)), "the engine renders a moving edit, not a still").toBeGreaterThan(0.5);

  for (const title of ["Every hue has a lever.", "Grade like a colorist.", "Give an edit a boundary.", /film stocks, modeled\./, "Light you can place.", /ways to remake a frame\./, "Straighten, correct, sharpen.", "All of it, on this device."]) {
    await page.keyboard.press("ArrowRight");
    await expect(intro.getByRole("heading", { name: title })).toBeVisible();
  }
  const proof = page.getByTestId("first-light-proof");
  await expect(proof).toContainText("Network requests while you explored");
  await expect.poll(async () => Number((await proof.locator("dd").first().textContent())?.replace(/\D/g, "") || 0)).toBeGreaterThan(30);

  await page.keyboard.press("Escape");
  await expect(intro).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("silvergrain:first-light:1"))).toBe("1");
  await page.reload();
  await expect(page.getByRole("dialog", { name: "Silvergrain introduction" })).toBeHidden();
});

test("first light still shows the photograph when WebGL is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      return type === "webgl" || type === "webgl2" ? null : Reflect.apply(getContext, this, [type, options]);
    } as typeof getContext;
  });
  await page.goto("/editor/");
  const intro = page.getByRole("dialog", { name: "Silvergrain introduction" });
  await expect(intro).toBeVisible();
  await intro.getByRole("button", { name: /Develop the photograph/ }).click();
  await expect(intro.getByRole("heading", { name: "Shape the light itself." })).toBeVisible();
  await expect(intro.locator(".fl-photo img")).toBeVisible({ timeout: 10_000 });
});

test("a chapter's try button opens the editor on the sample with that tool", async ({ page }) => {
  await page.goto("/editor/");
  const intro = page.getByRole("dialog", { name: "Silvergrain introduction" });
  await expect(intro).toBeVisible();
  await intro.getByRole("button", { name: /Develop the photograph/ }).click();
  await expect(intro.getByRole("heading", { name: "Shape the light itself." })).toBeVisible();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await intro.getByRole("button", { name: /Try masks on this photo/ }).click();
  await expect(intro).toBeHidden();
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Masks", exact: true })).toHaveAttribute("aria-checked", "true");
});

test("trying Detail opens the Geometry controls and places the keyboard there", async ({ page }) => {
  await page.goto("/editor");
  const intro = page.getByRole("dialog", { name: "Silvergrain introduction" });
  await intro.getByRole("navigation").getByRole("button", { name: /Detail$/ }).click();
  await intro.getByRole("button", { name: /Try detail on this photo/ }).click();
  const header = page.getByRole("button", { name: "Geometry", exact: true });
  await expect(header).toHaveAttribute("aria-expanded", "true");
  await expect(header).toBeInViewport();
  await expect(header).toBeFocused();
});

test.describe("phone with reduced motion", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, contextOptions: { reducedMotion: "reduce" } });

  test("keeps the photograph, chapter text and navigation readable and the idle preview still", async ({ page }) => {
    await page.goto("/editor");
    expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    const intro = page.getByRole("dialog", { name: "Silvergrain introduction" });
    const wordmark = intro.getByRole("heading", { name: "Silvergrain", exact: true });
    await expect(wordmark).toBeVisible();
    expect((await wordmark.boundingBox())!.width).toBeGreaterThan(100);
    await intro.getByRole("button", { name: /Develop the photograph/ }).tap();
    await expect(intro.locator(".fl-photo")).toHaveAttribute("data-visible", "true");
    await expect(intro.locator(".fl-readouts dd").first()).toBeVisible();
    const frame = await engineFrame(page);
    await page.waitForTimeout(350);
    expect(await engineFrame(page)).toEqual(frame);

    await page.keyboard.press("End");
    const selected = intro.getByRole("navigation").getByRole("button", { name: /Deliver/ });
    await expect(selected).toHaveAttribute("aria-current", "step");
    await expect(selected).toBeInViewport({ ratio: 1 });
    const photo = (await intro.locator(".fl-photo").boundingBox())!;
    const panel = (await intro.locator(".fl-panel").boundingBox())!;
    expect(panel.y).toBeGreaterThan(photo.y + photo.height);
    const edit = intro.getByRole("button", { name: "Edit this one" });
    await expect(edit).toBeInViewport({ ratio: 1 });
    await edit.tap();
    await expect(intro).toBeHidden();
  });
});
