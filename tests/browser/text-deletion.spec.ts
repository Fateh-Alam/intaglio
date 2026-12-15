import { expect, test, type Locator, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const rows = (page: Page) => page.locator(".type-objects [data-layer-id]");

// Exercise both editing keys with the caret inside real text, even on a Mac
// where Home and End may scroll the document instead of moving the caret.
async function typeWords(input: Locator) {
  await input.fill("NIGHT!?");
  await input.press("ArrowLeft");
  await input.press("Delete");
  await expect(input).toHaveValue("NIGHT!");
  await input.press("Backspace");
  await expect(input).toHaveValue("NIGHT");
}

for (const mode of ["Glitch", "Deadass"] as const) {
  test.describe(mode, () => {
    test.use({ viewport: { width: 1440, height: 960 } });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(value => {
        localStorage.setItem("silvergrain:interface:1", JSON.stringify(value));
      }, mode === "Glitch" ? "tactile" : "classic");
      await page.goto("/editor?sample=1");
      await expect(button(page, "Interface · " + mode)).toBeVisible();
      await expect(page.getByTestId("photo-frame")).toBeVisible();
      await page.keyboard.press("t");
      await expect(page.locator(".sg-type")).toBeVisible();
    });

    test("a sticker needs a selection and deletion has its own Undo after typing on the photo", async ({ page }) => {
      await button(page, "Add Firebird sticker").click();
      const sticker = page.locator(".type-move");
      await expect(sticker).toHaveAttribute("aria-pressed", "true");
      await page.locator(".type-stage").click({ position: { x: 10, y: 10 } });
      await expect(sticker).toHaveAttribute("aria-pressed", "false");
      await page.keyboard.press("Delete");
      await page.keyboard.press("Backspace");
      await expect(sticker).toBeVisible();
      await expect(rows(page)).toHaveCount(1);

      await sticker.dblclick();
      await typeWords(field(page, "Edit on photograph"));
      // Keep the last edit pending. A pointer click would flush its history entry.
      await page.keyboard.press("Enter");
      await page.keyboard.press(mode === "Glitch" ? "Delete" : "Backspace");
      await expect(sticker).toHaveCount(0);
      await expect(rows(page)).toHaveCount(0);
      await button(page, "Undo").click();
      await expect(sticker).toHaveAccessibleName(/NIGHT/);
      await expect(field(page, "Layer text")).toHaveValue("NIGHT");
      await button(page, "Redo").click();
      await expect(sticker).toHaveCount(0);
      await expect(rows(page)).toHaveCount(0);
    });

    test("the built-in title respects locking and can be deleted without losing the dateline", async ({ page }) => {
      await page.getByRole("button", { name: /^Apply Opening title/ }).click();
      const title = page.getByTestId("title-handle-title");
      const dateline = page.getByTestId("title-handle-dateline");
      const titleRow = page.locator('.type-objects [data-layer-id="title"]');
      await expect(button(page, "Hide Title")).toBeVisible();
      await typeWords(field(page, "Title text"));
      await button(page, "Lock layer").click();
      await expect(button(page, "Delete text layer")).toBeDisabled();
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Delete");
      await expect(titleRow).toContainText("NIGHT");
      await button(page, "Unlock layer").click();
      await expect(title).toHaveAccessibleName(/NIGHT/);
      await title.click();
      await page.keyboard.press(mode === "Glitch" ? "Backspace" : "Delete");
      await expect(title).toHaveCount(0);
      await expect(titleRow).toHaveCount(0);
      await expect(dateline).toBeVisible();
      await button(page, "Undo").click();
      await expect(title).toHaveAccessibleName(/NIGHT/);
      await expect(button(page, "Hide Title")).toBeVisible();
      await button(page, "Redo").click();
      await expect(titleRow).toHaveCount(0);
      await expect(dateline).toBeVisible();
    });

    test("reordering skips unused roles and hiding a default title keeps it accessible", async ({ page }) => {
      await page.getByRole("button", { name: /^Apply Opening title/ }).click();
      await expect(rows(page)).toHaveCount(2);
      await expect(rows(page).last()).toHaveAttribute("data-layer-id", "title");
      await button(page, "Bring forward").click();
      await expect(rows(page).first()).toHaveAttribute("data-layer-id", "title");
      await button(page, "Hide Title").click();
      await expect(rows(page)).toHaveCount(2);
      await expect(page.getByTestId("title-handle-title")).toHaveCount(0);
      await button(page, "Show Title").click();
      await expect(page.getByTestId("title-handle-title")).toBeVisible();
      await button(page, "Send backward").click();
      await expect(rows(page).last()).toHaveAttribute("data-layer-id", "title");
      await button(page, "Delete text layer").click();
      await expect(rows(page)).toHaveCount(1);
      await button(page, "Director’s mode").click();
      await button(page, "Apply Redline poster").click();
      await expect(field(page, "Title text")).not.toHaveValue("");
      await expect(rows(page)).toHaveCount(5);
    });

    test("deleting a selected text row leaves its identical frontmost copy intact", async ({ page }) => {
      await button(page, "Add text").click();
      const input = field(page, "Layer text");
      await expect(input).toBeFocused();
      await typeWords(input);
      const originalId = await rows(page).first().getAttribute("data-layer-id");
      expect(originalId).toBeTruthy();
      const original = page.getByTestId("title-handle-" + originalId);
      await button(page, "Duplicate layer").click();
      await expect(rows(page)).toHaveCount(2);
      const copyId = await rows(page).first().getAttribute("data-layer-id");
      expect(copyId).toBeTruthy();
      expect(copyId).not.toBe(originalId);
      const copy = page.getByTestId("title-handle-" + copyId);
      const lower = rows(page).nth(1).locator("button[aria-pressed]");
      await lower.click();
      await expect(lower).toHaveAttribute("aria-pressed", "true");
      await expect(original).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press(mode === "Glitch" ? "Delete" : "Backspace");
      await expect(original).toHaveCount(0);
      await expect(copy).toBeVisible();
      await expect(rows(page)).toHaveCount(1);
      await button(page, "Undo").click();
      await expect(original).toBeVisible();
      await expect(copy).toBeVisible();
      await button(page, "Redo").click();
      await expect(original).toHaveCount(0);
      await expect(copy).toBeVisible();
      await rows(page).first().locator("button[aria-pressed]").click();
      await button(page, "Delete text layer").click();
      await expect(copy).toHaveCount(0);
      await expect(rows(page)).toHaveCount(0);
      await button(page, "Undo").click();
      await expect(copy).toBeVisible();
    });
  });
}
