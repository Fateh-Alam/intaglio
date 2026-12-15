import { expect, test, type Locator, type Page } from "@playwright/test";
import { EFFECT_BY_ID } from "../../app/editor/effects/catalog";
import { STUDIO_LOOKS } from "../../app/editor/effects/studioLooks";

const button = (root: Page | Locator, name: string) => root.getByRole("button", { name, exact: true });
const library = (page: Page) => page.getByRole("complementary", { name: "Editor library" });

for (const mode of ["Glitch", "Deadass"] as const) {
  test.describe(mode, () => {
    test.use({ viewport: { width: 1440, height: 940 } });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(value => {
        localStorage.setItem("silvergrain:interface:1", JSON.stringify(value));
      }, mode === "Glitch" ? "tactile" : "classic");
      await page.goto("/editor?sample=1");
      await expect(button(page, "Interface · " + mode)).toBeVisible();
      await expect(page.getByTestId("photo-frame")).toBeVisible();
    });

    test("Contact Sheet compares finished looks without changing the photo until Apply", async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 680 });
      const open = async () => {
        await button(page, "File").click();
        await page.getByRole("menuitem", { name: "Contact Sheet…" }).click();
      };
      const sheet = page.getByRole("dialog", { name: "Contact Sheet" });
      const undo = button(page, "Undo");
      await open();
      await expect(sheet.locator("img")).toHaveCount(6, { timeout: 30000 });
      await expect(button(sheet, "Apply look")).toBeDisabled();
      const compare = button(sheet, "Compare with current photo");
      await expect(compare).toBeDisabled();
      await sheet.getByLabel("Look for frame 01").selectOption("film:fujifilm_velvia_50");
      const frame = button(sheet, "Frame 01 · Velvet 50");
      await frame.click();
      const current = await button(sheet, "Frame 00 · Current edit").locator("img").evaluate(img => img.getAttribute("src")!);
      const proof = await frame.locator("img").evaluate(img => img.getAttribute("src")!);
      expect(proof).not.toEqual(current);
      const checkComparison = async (held: boolean) => {
        await expect(compare).toHaveAttribute("aria-pressed", String(held));
        await expect(frame).toHaveAttribute("aria-pressed", "true");
        await expect(frame.locator("img")).toHaveAttribute("src", held ? current : proof);
      };

      await compare.hover();
      await page.mouse.down();
      await checkComparison(true);
      await page.mouse.move(512, 340); // Release away from the button, over the sheet.
      await page.mouse.up();
      await checkComparison(false);
      await compare.focus();
      await page.keyboard.down("Space");
      await checkComparison(true);
      await page.keyboard.up("Space");
      await checkComparison(false);
      await page.keyboard.down("Enter");
      await checkComparison(true);
      await button(sheet, "Cancel").focus();
      await checkComparison(false);
      await page.keyboard.up("Enter");
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await expect(undo).toBeDisabled();
      await open();
      await button(sheet, "Frame 01 · Portrait 400").click();
      await button(sheet, "Apply look").click();
      await expect(sheet).toHaveCount(0);
      await undo.click();
      await expect(undo).toBeDisabled();
      await expect(button(page, "Redo")).toBeEnabled();
    });

    test("Film Vault keeps a stock and a recipe with the same name independent", async ({ page }) => {
      const panel = library(page);
      const openLooks = () => mode === "Glitch"
        ? button(page.getByRole("navigation", { name: "Workspace tools" }), "Looks").click()
        : button(page, "Show editor library").click();
      const collection = (name: string) => panel.getByRole("radio", { name, exact: true });
      const stockStar = button(panel, "Remove Portrait 400 stock from Film Vault");
      const recipeStar = button(panel, "Remove Portrait 400 recipe from Film Vault");
      const amount = panel.getByRole("slider", { name: "Portrait 400", exact: true });

      await openLooks();
      await panel.getByLabel("Search films").fill("Portrait 400");
      await button(panel, "Add Portrait 400 stock to Film Vault").click();
      await expect(stockStar).toHaveAttribute("aria-pressed", "true");
      await expect(amount).toHaveCount(0);
      await collection("Recipes").click();
      await panel.getByLabel("Search recipes").fill("Portrait 400");
      await button(panel, "Add Portrait 400 recipe to Film Vault").press("Enter");
      await expect(recipeStar).toHaveAttribute("aria-pressed", "true");
      await expect(amount).toHaveCount(0);
      await expect(button(page, "Undo")).toBeDisabled();
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem("silvergrain:film-vault:1") ?? "[]").sort()))
        .toEqual(["film:kodak_portra_400", "recipe:kodak-portra-400"]);

      // A new editor document must read the saved IDs without applying the looks.
      await page.goto("/editor?sample=1");
      await openLooks();
      await collection("Film Vault").click();
      await expect(panel.getByText("2 saved", { exact: true })).toBeVisible();
      const search = panel.getByLabel("Search Film Vault");
      await search.fill("absent-from-vault");
      await expect(panel.getByText(/No favourites match/)).toBeVisible();
      await search.clear();
      const entries = panel.getByRole("button", { name: /^Portrait 400\b/ });
      await expect(entries).toHaveCount(2);
      const stock = entries.filter({ has: page.locator('[data-film-id="kodak_portra_400"]') });
      const recipe = entries.filter({ hasNot: page.locator("[data-film-id]") });
      await expect(stock.locator("canvas[data-ready]")).toBeVisible({ timeout: 25_000 });
      await expect(recipe.locator("canvas[data-ready]")).toBeVisible({ timeout: 25_000 });
      await stock.hover();
      await expect(stock).toHaveAttribute("data-preview", "true");
      await expect(stock).toHaveAttribute("aria-pressed", "false");
      await stock.click();
      await expect(stock).toHaveAttribute("aria-pressed", "true");
      await expect(panel.getByText("Grain & halation", { exact: true })).toBeVisible();
      await recipe.click();
      await expect(recipe).toHaveAttribute("aria-pressed", "true");
      await expect(panel.getByText("Grain & halation", { exact: true })).toBeHidden();
      const before = await amount.getAttribute("aria-valuenow");
      await amount.press("ArrowLeft");
      await expect(amount).not.toHaveAttribute("aria-valuenow", before!);

      await stockStar.press("Enter");
      await expect(search).toBeFocused();
      await expect(stock).toHaveCount(0);
      await expect(recipe).toHaveAttribute("aria-pressed", "true");
      await recipeStar.click();
      await expect(panel.getByText(/Star a film stock or recipe/)).toBeVisible();
      await expect(panel.getByText("0 saved", { exact: true })).toBeVisible();
      await expect(amount).toBeVisible();
    });

    test("Playground rolls preview only and commit the chosen Studio layers in one undo step", async ({ page }) => {
      const panel = library(page);
      const game = panel.getByRole("group", { name: "Playground", exact: true });
      const roll = button(game, "Playground · Roll a look");
      const again = button(game, "Try another Playground look");
      const status = game.getByRole("status");
      const badge = page.getByText("Preview", { exact: true });
      const undo = button(page, "Undo");
      const stack = panel.getByRole("list", { name: "Creative effect stack" });
      const layers = stack.locator("button[aria-expanded]");
      const expectedLayers = async () => {
        const message = await status.innerText();
        const look = STUDIO_LOOKS.find(item => message.startsWith(`Previewing ${item.name}.`));
        expect(look, message).toBeDefined();
        return look!.layers.map(([effect]) => EFFECT_BY_ID.get(effect)!.name);
      };

      await button(page, "Browse effects").click();
      await roll.click();
      await expect(badge).toBeVisible();
      const first = await status.innerText();
      await again.click();
      await expect(status).not.toHaveText(first);
      await button(game, "Previous Playground look").click();
      await expect(status).toHaveText(first);
      await again.click({ modifiers: ["Shift"] });
      const darkroom = await status.innerText();
      expect(STUDIO_LOOKS.some(item => item.group === "Darkroom" && darkroom.startsWith("Previewing " + item.name + "."))).toBe(true);
      await again.press("ArrowLeft");
      await expect(status).toHaveText(first);
      await expect(stack).toHaveCount(0);
      await expect(undo).toBeDisabled();
      await again.press("Escape");
      await expect(roll).toBeFocused();
      await expect(badge).toBeHidden();
      await roll.press("Enter");
      await button(game, "Cancel").click();
      await expect(badge).toBeHidden();
      await expect(undo).toBeDisabled();

      await roll.click();
      await button(panel, "Close panel").click();
      await expect(badge).toBeHidden();
      await expect(panel).toBeHidden();
      await button(page, "Browse effects").click();
      await roll.click();
      const selected = await expectedLayers();
      await button(game, "Apply look").click();
      await expect(badge).toBeHidden();
      await expect(layers).toHaveText(selected);
      await undo.click();
      await expect(stack).toHaveCount(0);
      await expect(undo).toBeDisabled();
      await button(page, "Redo").click();
      await expect(layers).toHaveText(selected);

      await panel.getByRole("radio", { name: "Studio looks", exact: true }).click();
      await roll.click();
      await expect(layers).toHaveText(selected);
      const replacement = await expectedLayers();
      await button(game, "Replace effects").click();
      await expect(layers).toHaveText(replacement);
      await undo.click();
      await expect(layers).toHaveText(selected);
    });
  });
}
