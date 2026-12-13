import { expect, test, type Page } from "@playwright/test";
import icons from "../../src-tauri/app-icons.json";

async function mockMac(page: Page, mode: "classic" | "tactile" = "classic") {
  await page.addInitScript(interfaceMode => {
    localStorage.setItem("silvergrain:first-light:1", "1");
    localStorage.setItem("silvergrain:interface:1", JSON.stringify(interfaceMode));
    let counter = 0;
    const callbacks = new Map<number, (event: { payload: string }) => void>();
    const menus = new Set<number>();
    window.addEventListener("mock-menu", event => {
      for (const id of menus) callbacks.get(id)?.({ payload: (event as CustomEvent<string>).detail });
    });
    Object.assign(window, {
      __TAURI_EVENT_PLUGIN_INTERNALS__: {
        unregisterListener(_name: string, id: number) { menus.delete(id); callbacks.delete(id); },
      },
      __TAURI_INTERNALS__: {
        transformCallback(callback: (event: { payload: string }) => void) {
          callbacks.set(++counter, callback);
          return counter;
        },
        async invoke(command: string, args: { id: string; event: string; handler: number }) {
          if (command === "plugin:event|listen") {
            if (args.event === "etch:menu") menus.add(args.handler);
            return args.handler;
          }
          if (command === "take_opened_files") return [];
          if (command === "viewport_open") throw new Error("No Metal in a browser");
          if (command === "current_app_icon") return localStorage.getItem("mock-icon") ?? "edgeprint";
          if (command === "set_app_icon") {
            if (args.id === "iris") await new Promise(resolve => setTimeout(resolve, 150));
            if (args.id === "mono") throw new Error("Write failed");
            localStorage.setItem("mock-icon", args.id);
            return args.id;
          }
        },
      },
    });
  }, mode);
}

const settings = (page: Page) => page.getByRole("dialog", { name: "Settings", exact: true });
const appearance = (page: Page) => page.getByRole("button", { name: /^Interface ·/ });

async function openSettings(page: Page) {
  await appearance(page).click();
  await page.getByRole("menuitem", { name: /Settings/ }).click();
  await expect(settings(page)).toBeVisible();
}

test("Mac Start screen shows all icons and restores the saved Dock choice", async ({ page }) => {
  await mockMac(page);
  await page.goto("/editor");
  await openSettings(page);
  const dialog = settings(page);
  const options = dialog.getByRole("radio");
  await expect(options).toHaveText(icons.map(icon => icon.name));
  await expect.poll(() => dialog.locator("img").evaluateAll(images =>
    images.every(image => image instanceof HTMLImageElement && image.naturalWidth === 192))).toBe(true);
  await expect(options.first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(dialog.getByRole("radio", { name: "Matcha" })).toBeChecked();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(appearance(page)).toBeFocused();
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("mock-menu", { detail: "app-settings" })));
  await expect(dialog.getByRole("radio", { name: "Matcha" })).toBeChecked();
  await dialog.getByRole("button", { name: "Reset to default" }).click();
  await expect(options.first()).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mock-icon"))).toBe("edgeprint");
});

test("Mac editor keeps focus in Settings, handles failed writes and accepts command search", async ({ page }) => {
  await mockMac(page, "tactile");
  await page.goto("/editor?sample=1");
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toBeVisible();
  await openSettings(page);
  const dialog = settings(page);
  await expect(dialog.getByRole("radio", { name: "Edgeprint" })).toBeChecked();
  await dialog.getByRole("radio", { name: "Noice" }).click();
  await dialog.getByRole("radio", { name: "Monochrome" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Couldn’t change");
  await expect(dialog.getByRole("radio", { name: "Noice" })).toBeChecked();
  await dialog.getByRole("button", { name: "Done" }).press("Tab");
  await expect(dialog.getByRole("button", { name: "Close settings" })).toBeFocused();
  await page.keyboard.press("Control+e");
  await page.mouse.click(7, 7);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Export Image" })).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search commands…").fill("app icon");
  await page.getByPlaceholder("Search commands…").press("Enter");
  await expect(dialog.getByRole("radio", { name: "Noice" })).toBeChecked();
});

test("web hides Mac Settings from menus and commands", async ({ page }) => {
  await page.goto("/editor?sample=1");
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toBeVisible();
  await appearance(page).click();
  await expect(page.getByRole("menuitemradio", { name: /Personality/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Settings/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search commands…").fill("app icon");
  await expect(page.getByText("No matching commands.")).toBeVisible();
});
