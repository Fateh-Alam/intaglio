import { expect, test, type Page } from "@playwright/test";
import type { UpdateProgress } from "../../app/lib/platform";

const desktop = process.env.ETCH_TARGET === "desktop";
const initial: UpdateProgress = {
  phase: "downloading", version: "1.0.0-rc.12", received: 1_048_576, total: 4_194_304,
};
const idle: UpdateProgress = { phase: "idle", version: "", received: 0, total: null };
const dialog = (page: Page) => page.getByRole("dialog", { name: "Silvergrain update" });

async function mount(page: Page, deferSnapshot = false) {
  await page.addInitScript(({ initial, deferSnapshot }) => {
    localStorage.setItem("silvergrain:first-light:1", "1");
    localStorage.setItem("silvergrain:interface:1", JSON.stringify(deferSnapshot ? "tactile" : "classic"));
    const callbacks = new Map<number, (event: { payload: UpdateProgress | string }) => void>();
    const subscriptions = new Set<number>();
    const menus = new Set<number>();
    let sequence = 0;
    let cancels = 0;
    window.addEventListener("mock-transfer", event => {
      for (const id of subscriptions) callbacks.get(id)?.({ payload: (event as CustomEvent<UpdateProgress>).detail });
    });
    window.addEventListener("mock-command", () => {
      for (const id of menus) callbacks.get(id)?.({ payload: "command-bar" });
    });
    Object.assign(window, {
      __TAURI_EVENT_PLUGIN_INTERNALS__: {
        unregisterListener(_name: string, id: number) { subscriptions.delete(id); menus.delete(id); callbacks.delete(id); },
      },
      __TAURI_INTERNALS__: {
        transformCallback(callback: (event: { payload: UpdateProgress | string }) => void) {
          callbacks.set(++sequence, callback);
          return sequence;
        },
        async invoke(command: string, args: { event: string; handler: number }) {
          if (command === "plugin:event|listen") {
            if (args.event === "etch:menu") menus.add(args.handler);
            if (args.event === "silvergrain:update-progress") subscriptions.add(args.handler);
            return args.handler;
          }
          if (command === "take_opened_files") return [];
          if (command === "update_progress") {
            sessionStorage.setItem("snapshot-requested", "yes");
            if (deferSnapshot) await new Promise(resolve => window.addEventListener("resolve-snapshot", resolve, { once: true }));
            return initial;
          }
          if (command === "cancel_update_download") {
            sessionStorage.setItem("cancels", String(++cancels));
            if (deferSnapshot) {
              await new Promise(resolve => window.addEventListener("reject-cancel", resolve, { once: true }));
              throw new Error("Only an active download can be cancelled.");
            }
            return null;
          }
        },
      },
    });
  }, { initial, deferSnapshot });
  await page.goto("/editor");
  if (desktop) await page.waitForFunction(() => sessionStorage.getItem("snapshot-requested") === "yes");
}

async function transfer(page: Page, next: UpdateProgress) {
  await page.evaluate(detail => window.dispatchEvent(new CustomEvent("mock-transfer", { detail })), next);
}

test.describe("Mac update progress", () => {
  test.skip(!desktop, "Serve the desktop export and set ETCH_TARGET=desktop.");

  test("restores precise bytes and waits for native idle after a single cancel", async ({ page }) => {
    await mount(page);
    const panel = dialog(page);
    await expect(panel).toBeVisible();
    await expect(panel.getByText(initial.version)).toBeVisible();
    await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
    await expect(panel.getByText("1.0 of 4.1 MB")).toBeVisible();
    await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "1,048,576 of 4,194,304 bytes");
    await transfer(page, { ...initial, received: 4_194_303 });
    await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "99.9");
    await page.keyboard.press("Control+k");
    await page.evaluate(() => window.dispatchEvent(new Event("mock-command")));
    await page.keyboard.press("Escape");
    await page.mouse.click(5, 5);
    await page.keyboard.press("Enter");
    await expect(panel).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("button", { name: "Cancel download" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("button", { name: "Cancelling…" })).toBeDisabled();
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => sessionStorage.getItem("cancels"))).toBe("1");
    await transfer(page, idle);
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Command bar" })).toHaveCount(0);
    await transfer(page, initial);
    await expect(panel.getByRole("button", { name: "Cancel download" })).toBeEnabled();
  });

  test("live bytes win over a stale snapshot and verification locks out late cancellation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mount(page, true);
    const panel = dialog(page);
    const rail = panel.getByRole("progressbar");
    const unknown = { ...initial, total: null, received: 6_003_502 };
    await transfer(page, unknown);
    await expect(panel.getByText("6.0 MB received")).toBeVisible();
    await expect(rail).toHaveAttribute("aria-valuetext", "6,003,502 bytes received");
    await page.evaluate(() => window.dispatchEvent(new Event("resolve-snapshot")));
    await expect(rail).not.toHaveAttribute("aria-valuenow");
    await expect(rail.locator("span")).toHaveCSS("animation-name", "none");
    await panel.getByRole("button", { name: "Cancel download" }).click();
    await expect(panel.getByRole("button")).toBeDisabled();
    await transfer(page, { ...unknown, phase: "verifying" });
    await expect(panel.getByRole("heading", { name: "Verifying signature" })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("reject-cancel")));
    await expect(panel.getByRole("alert")).toHaveCount(0);
    for (const phase of ["installing", "restarting"] as const) {
      await transfer(page, { ...unknown, phase });
      await expect(panel.getByRole("heading", { name: new RegExp(phase, "i") })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(panel).toBeVisible();
      await expect(panel.getByRole("button")).toHaveCount(0);
    }
    await transfer(page, idle);
    await expect(panel).toHaveCount(0);
  });
});

test("web has no native update listener or dialog", async ({ page }) => {
  test.skip(desktop, "This check uses the web build.");
  await mount(page);
  await expect(page.getByRole("button", { name: /^Interface ·/ })).toBeVisible();
  await transfer(page, initial);
  await expect(dialog(page)).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("snapshot-requested"))).toBeNull();
});
