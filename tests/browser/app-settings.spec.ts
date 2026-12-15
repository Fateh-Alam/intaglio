import { expect, test, type Page } from "@playwright/test";
import icons from "../../src-tauri/app-icons.json";
import { version } from "../../package.json";

async function mockMac(page: Page, mode: "classic" | "tactile" = "classic") {
  await page.addInitScript(interfaceMode => {
    localStorage.setItem("silvergrain:first-light:1", "1");
    if (!localStorage.getItem("silvergrain:interface:1")) {
      localStorage.setItem("silvergrain:interface:1", JSON.stringify(interfaceMode));
    }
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
        async invoke(command: string, args: { id: string; event: string; handler: number; automatic?: boolean }) {
          if (command === "plugin:event|listen") {
            if (args.event === "etch:menu") menus.add(args.handler);
            return args.handler;
          }
          if (command === "take_opened_files") return [];
          if (command === "viewport_open") throw new Error("No Metal in a browser");
          if (command === "update_preferences") return {
            version: "1.0.0-rc.12", automatic: localStorage.getItem("mock-auto") !== "false",
            available: true, lastAttempt: Number(localStorage.getItem("mock-attempt")) || null,
          };
          if (command === "set_automatic_updates") {
            localStorage.setItem("mock-auto", String(args.automatic));
            return args.automatic;
          }
          if (command === "check_for_updates") {
            localStorage.setItem("mock-attempt", String(Math.floor(Date.now() / 1000)));
            return null;
          }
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
  const options = dialog.getByRole("radiogroup", { name: "App icon" }).getByRole("radio");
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
  await dialog.getByRole("button", { name: "Reset icon" }).click();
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

for (const host of ["web", "Mac"] as const) {
  test(host + " previews each Glitch cue only on request with sound enabled", async ({ page }) => {
    if (host === "Mac") await mockMac(page, "tactile");
    await page.addInitScript(() => {
      // Observe real source starts. Ordinary control clicks are shorter than 100 ms.
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (this: AudioBufferSourceNode, ...args: Parameters<typeof start>) {
        const ms = Math.round((this.buffer?.duration ?? 0) * 1000);
        if (ms >= 100) {
          const data = document.documentElement.dataset;
          data.signatureStarts = (data.signatureStarts ?? "") + ms + ",";
        }
        return start.apply(this, args);
      };
    });
    await page.goto("/editor");
    await openSettings(page);
    const dialog = settings(page);
    const controls = dialog.getByRole("tab", { name: "Controls" });
    const enabled = dialog.getByRole("switch", { name: "Control sounds" });
    const group = dialog.getByRole("group", { name: "Glitch sound previews" });
    const played = () => page.evaluate(() => document.documentElement.dataset.signatureStarts ?? "");
    await controls.click();
    await expect(group).toHaveCount(0);
    await enabled.check();
    await expect(group.getByRole("button")).toHaveCount(4);
    expect(await played()).toBe("");
    for (const name of ["Import", "Develop", "Save", "Export"]) {
      const preview = group.getByRole("button", { name: "Preview " + name + " sound", exact: true });
      if (name === "Import") await preview.press("Enter");
      else await preview.click();
    }
    expect(await played()).toBe("160,240,130,290,");
    await dialog.getByRole("tab", { name: "Appearance" }).click();
    await controls.click();
    await expect(group).toBeVisible();
    await expect(enabled).toBeChecked();
    await enabled.uncheck();
    await expect(group).toHaveCount(0);
    await expect(enabled).not.toBeChecked();
    expect(await played()).toBe("160,240,130,290,");
  });
}

test("web Settings restores the interface, workspace and guide without Mac-only controls", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 680 });
  const iconRequests: string[] = [];
  page.on("request", request => {
    if (request.resourceType() === "image" && new URL(request.url()).pathname.startsWith("/app-icons/")) iconRequests.push(request.url());
  });
  await page.goto("/editor");
  await openSettings(page);
  const dialog = settings(page);
  const tab = (name: string) => dialog.getByRole("tab", { name, exact: true });
  const toggle = (name: string) => dialog.getByRole("switch", { name, exact: true });
  await expect(dialog.getByRole("tab")).toHaveText(["Appearance", "Workspace", "Controls", "Export", "Guide"]);
  await expect(dialog.getByRole("radio", { name: "Deadass" })).toBeFocused();
  await expect(dialog.getByRole("radiogroup", { name: "App icon" })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Reset icon" })).toHaveCount(0);
  await tab("Appearance").press("End");
  await expect(tab("Guide")).toBeFocused();
  await expect(dialog.getByText(/First Light|What’s new|soundtrack/)).toHaveCount(0);
  await toggle("Larger text").check();
  await toggle("Resume the last lesson").check();
  await tab("Guide").press("ArrowRight");
  await expect(tab("Appearance")).toBeFocused();
  await tab("Controls").click();
  await expect(toggle("Trackpad haptics")).toHaveCount(0);
  await toggle("Control sounds").check();
  await toggle("Reduce motion").check();
  await toggle("Neutral workspace").check();
  await dialog.getByLabel("Tooltips").selectOption("slow");
  await tab("Workspace").click();
  await dialog.getByLabel("Preview quality").selectOption("draft");
  await dialog.getByRole("button", { name: "Medium grey" }).click();
  await tab("Appearance").click();
  await dialog.getByRole("radio", { name: "Glitch" }).click();
  await expect(dialog.getByRole("radio", { name: "Glitch" })).toBeChecked();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(appearance(page)).toHaveAccessibleName("Interface · Glitch");
  await page.reload();
  await openSettings(page);
  await expect(dialog.getByRole("radio", { name: "Glitch" })).toBeChecked();
  await tab("Workspace").click();
  await expect(dialog.getByLabel("Preview quality")).toHaveValue("draft");
  await expect(dialog.getByRole("button", { name: "Medium grey" })).toHaveAttribute("aria-pressed", "true");
  await tab("Controls").click();
  for (const name of ["Control sounds", "Reduce motion", "Neutral workspace"]) await expect(toggle(name)).toBeChecked();
  await expect(dialog.getByLabel("Tooltips")).toHaveValue("slow");
  await tab("Guide").click();
  await expect(toggle("Resume the last lesson")).toBeChecked();
  await dialog.getByRole("button", { name: "Open Guide" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".sg-guide-dialog")).toHaveAttribute("data-large-text", "true");
  expect(iconRequests).toEqual([]);
});

test("web Settings opens from File, command search and the shortcut while export defaults respect open edits", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("silvergrain:interface:1", JSON.stringify("tactile")));
  await page.goto("/editor?sample=1");
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
  await expect(exposure).toBeVisible();
  await exposure.press("ArrowRight");
  const edited = await exposure.getAttribute("aria-valuenow");
  const dialog = settings(page);
  const tab = dialog.getByRole("tab", { name: "Export", exact: true });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Settings/ }).click();
  await tab.click();
  await dialog.getByLabel("Default file format").selectOption("image/png");
  await dialog.getByLabel("Default export scale").selectOption("0.5");
  await expect(dialog.getByLabel("Default PNG colour and range")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(exposure).toHaveAttribute("aria-valuenow", edited!);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const delivery = page.getByRole("dialog", { name: "Export Image", exact: true });
  const active = (name: string) => expect(delivery.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  await active("JPG");
  await active("1×");
  await page.keyboard.press("Escape");
  await page.goto("/editor?sample=1");
  await expect(exposure).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await active("PNG");
  await active("0.5×");
  await expect(delivery.locator("#delivery-profile")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(delivery).toHaveCount(0);
  await page.keyboard.press("Control+k");
  const search = page.getByPlaceholder("Search commands…");
  await search.fill("app icon");
  await expect(page.getByText("No matching commands.")).toBeVisible();
  await search.fill("preferences");
  await search.press("Enter");
  await tab.click();
  await expect(dialog.getByLabel("Default file format")).toHaveValue("image/png");
  await dialog.getByRole("button", { name: "Use last settings" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press("Control+Comma");
  await expect(dialog).toBeVisible();
  await tab.click();
  await expect(dialog.getByRole("button", { name: "Use these defaults" })).toBeVisible();
});

test.describe("Mac workspace", () => {
  test.skip(process.env.ETCH_TARGET !== "desktop", "Packaged Mac editor");

  test("rolls a fresh exercise on Firebird and protects the current edit", async ({ page }) => {
    await mockMac(page, "tactile");
    await page.goto("/editor");
    const url = page.url();
    const reader = page.getByRole("dialog", { name: "Silvergrain guide" });
    await page.getByRole("button", { name: "Surprise me" }).click();
    const heading = reader.locator("h1");
    await expect(heading).toBeVisible();
    const first = await heading.textContent();
    await reader.getByRole("button", { name: "Surprise me" }).click();
    await expect(heading).not.toHaveText(first!);
    await expect(reader.locator(".sg-lesson-sample")).toBeVisible();
    await reader.getByRole("button", { name: "Enlarge sample" }).click();
    await expect(reader.locator(".sg-photo")).toBeVisible();
    await expect(heading).toBeHidden();
    await reader.getByRole("button", { name: "Restore sample size" }).click();
    await expect(heading).toBeVisible();
    await reader.getByRole("button", { name: "Save page" }).click();
    await reader.getByRole("button", { name: "Mark complete" }).click();
    await expect(reader.getByText("Noice!", { exact: true })).toBeVisible();
    await reader.getByRole("button", { name: "Practice on Firebird" }).click();
    const practice = page.getByRole("region", { name: "Guided practice" });
    await expect(practice).toBeVisible();
    await practice.getByLabel("End practice").click();
    const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
    await exposure.press("ArrowRight");
    const edited = await exposure.getAttribute("aria-valuenow");
    await page.evaluate(() => dispatchEvent(new CustomEvent("mock-menu", { detail: "silvergrain-guide" })));
    await expect(reader).toBeVisible();
    await expect(reader.locator("a")).toHaveCount(0);
    if (await reader.getByRole("slider", { name: "Compare original and edit" }).count()) {
      await reader.getByRole("slider", { name: "Exposure", exact: true }).press("ArrowRight");
    }
    await page.keyboard.press("Control+e");
    await reader.getByRole("button", { name: "Close guide" }).click();
    await expect(exposure).toHaveAttribute("aria-valuenow", edited!);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(url);
  });

  test("keeps compact help, Mac notes and commands in place", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 680 });
    await mockMac(page, "tactile");
    await page.goto("/editor");
    const desk = page.locator(".sg-desk");
    await expect(desk).toBeVisible();
    await expect(desk.locator("a")).toHaveCount(0);
    await desk.getByRole("button", { name: "What’s new" }).click();
    const notes = page.getByRole("dialog", { name: "What’s new" });
    const latest = notes.locator(".sg-mac-note").first();
    await expect(latest.locator(".sg-mac-note-version")).toHaveText(version);
    await expect(latest.locator("li").first()).toBeVisible();
    await expect(latest.locator("li").first()).toHaveText(/\S/);
    await expect(notes.locator("img")).toHaveCount(12);
    await notes.getByRole("button", { name: "Done" }).click();
    await desk.getByRole("button", { name: "Guide", exact: true }).click();
    await page.getByRole("button", { name: "Browse & search" }).click();
    const search = page.getByLabel("Search guide");
    await search.fill("ripple");
    await search.press("Enter");
    await expect(page.getByRole("heading", { name: "Ripple", exact: true })).toBeVisible();
    // While search still has focus, Escape clears the query. Navigation
    // hands focus to the article on the next animation frame.
    await expect(page.getByRole("article", { name: "Ripple", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.evaluate(() => dispatchEvent(new CustomEvent("mock-menu", { detail: "show-shortcuts" })));
    await expect(page.locator("dialog.sg-reference")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(desk).toBeVisible();
    await expect(page).toHaveURL(/\/editor\/?$/);
  });
});

test("Settings switches both ways, retaining the icon, photo and adjustments", async ({ page }) => {
  await mockMac(page, "classic");
  await page.setViewportSize({ width: 1024, height: 680 });
  await page.goto("/editor?sample=1");
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true });
  await exposure.press("ArrowRight");
  const value = await exposure.getAttribute("aria-valuenow");
  await openSettings(page);
  const dialog = settings(page);
  const personality = dialog.getByRole("radio", { name: "Glitch" });
  const deadass = dialog.getByRole("radio", { name: "Deadass" });
  const icon = dialog.getByRole("radio", { name: "Noice" });
  await icon.click();
  await expect(deadass).toBeChecked();
  await expect(deadass.locator('svg[data-face-icon="classic"]')).toBeVisible();
  await expect(personality.locator('svg[data-face-icon="tactile"]')).toBeVisible();
  // Both keystrokes land before the first shutter frame, even on a busy Mac.
  await deadass.evaluate(control => {
    control.focus();
    for (const key of ["ArrowLeft", "ArrowRight"]) {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    }
  });
  await expect(dialog.locator("canvas")).toHaveCount(0);
  await expect(deadass).toBeChecked();
  await expect(deadass).toBeFocused();
  await personality.click();
  await expect(personality).toBeChecked();
  await expect(icon).toBeChecked();
  await expect(dialog.locator("canvas")).toHaveCount(0);
  await personality.press("ArrowRight");
  await expect(deadass).toBeChecked();
  await expect(deadass).toBeFocused();
  await expect(icon).toBeChecked();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await deadass.press("ArrowLeft");
  await expect(personality).toBeChecked();
  await expect(dialog.locator("canvas")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(appearance(page)).toHaveAccessibleName("Interface · Glitch");
  await expect(exposure).toHaveAttribute("aria-valuenow", value!);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("silvergrain:interface:1"))).toBe('"tactile"');
  await page.reload();
  await expect(appearance(page)).toHaveAccessibleName("Interface · Glitch");
  await openSettings(page);
  await expect(personality).toBeChecked();
  await expect(icon).toBeChecked();
});
test("Settings tabs share workspace and control preferences, help and the updater", async ({ page }) => {
  await mockMac(page, "tactile");
  await page.setViewportSize({ width: 1024, height: 680 });
  await page.goto("/editor");
  await openSettings(page);
  const dialog = settings(page);
  const tab = (name: string) => dialog.getByRole("tab", { name, exact: true });
  const toggle = (name: string) => dialog.getByRole("switch", { name, exact: true });
  await expect(dialog.getByRole("tab")).toHaveCount(6);
  await tab("Appearance").press("ArrowDown");
  await expect(tab("Workspace")).toBeFocused();
  await dialog.getByLabel("Preview quality").selectOption("draft");
  await dialog.getByRole("button", { name: "Medium grey" }).click();
  await dialog.getByLabel("Histogram", { exact: true }).selectOption("hidden");
  await toggle("Clipping warnings").check();
  await tab("Controls").click();
  await toggle("Control sounds").check();
  await toggle("Trackpad haptics").uncheck();
  await toggle("Neutral workspace").check();
  await toggle("Reduce motion").check();
  await dialog.getByLabel("Tooltips").selectOption("slow");
  await tab("Guide").click();
  await toggle("Larger text").check();
  await toggle("Resume the last lesson").check();
  await toggle("Play the soundtrack").uncheck();
  await tab("Updates").click();
  await toggle("Check automatically").uncheck();
  await expect(toggle("Check automatically")).toBeEnabled();
  await dialog.getByRole("button", { name: "Check for Updates" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("mock-attempt"))).toBeTruthy();
  await page.reload();
  await openSettings(page);
  await tab("Updates").click();
  await expect(toggle("Check automatically")).not.toBeChecked();
  await tab("Workspace").click();
  await expect(dialog.getByLabel("Preview quality")).toHaveValue("draft");
  await expect(dialog.getByRole("button", { name: "Medium grey" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByLabel("Histogram", { exact: true })).toHaveValue("hidden");
  await expect(toggle("Clipping warnings")).not.toBeChecked();
  await tab("Controls").click();
  await expect(toggle("Control sounds")).toBeChecked();
  await expect(toggle("Trackpad haptics")).not.toBeChecked();
  await expect(toggle("Neutral workspace")).toBeChecked();
  await expect(toggle("Reduce motion")).toBeChecked();
  await expect(dialog.getByLabel("Tooltips")).toHaveValue("slow");
  await tab("Guide").click();
  await expect(toggle("Play the soundtrack")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Open Guide" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".sg-guide-dialog")).toHaveAttribute("data-large-text", "true");
});

test("export preferences seed a new edit without changing a photo already open", async ({ page }) => {
  await mockMac(page, "tactile");
  await page.goto("/editor");
  await openSettings(page);
  const dialog = settings(page);
  const tab = dialog.getByRole("tab", { name: "Export", exact: true });
  const format = dialog.getByLabel("Default file format");
  await tab.click();
  await format.selectOption("image/png");
  await dialog.getByLabel("Default export scale").selectOption("2");
  const mac = await page.evaluate(() => navigator.platform.startsWith("Mac"));
  if (mac) await dialog.getByLabel("Default PNG colour and range").selectOption("p3");
  await page.reload();
  await page.getByText("Sample Photograph", { exact: true }).click();
  await openSettings(page);
  await tab.click();
  await expect(format).toHaveValue("image/png");
  await format.selectOption("image/jpeg");
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.evaluate(() => dispatchEvent(new CustomEvent("mock-menu", { detail: "export-image" })));
  const exportPanel = page.locator(".sg-delivery");
  await expect(exportPanel.getByRole("button", { name: "PNG", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(exportPanel.getByRole("button", { name: "2×", exact: true })).toHaveAttribute("aria-pressed", "true");
  if (mac) await expect(page.locator("#delivery-profile")).toHaveValue("p3");
});
