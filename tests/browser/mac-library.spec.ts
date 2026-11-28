import { expect, test } from "@playwright/test";

test("Library keeps the selection when an original cannot open and disables missing-only exports", async ({ page }) => {
  await page.addInitScript(() => {
    let eventId = 0;
    const catalog = {
      folders: [{ id: 1, path: "/fixtures", name: "Fixtures", count: 2 }],
      photos: [
        { id: 1, folderId: 1, name: "broken.jpg", raw: false, available: true, revision: "1", rating: 4, flag: 1 },
        { id: 2, folderId: 1, name: "missing.jpg", raw: false, available: false, revision: "1", rating: 0, flag: 0 },
      ],
    };
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: () => ++eventId,
        metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
        invoke: async (command: string, args?: { message?: string }) => {
          switch (command) {
            case "take_opened_files": return [];
            case "library_catalog": return catalog;
            case "library_preview": throw new Error("Fixture preview unavailable");
            case "library_read": return new Uint8Array([1, 2, 3]).buffer;
            case "show_message":
              document.documentElement.dataset.testLibraryMessage = args?.message ?? "";
              return;
            case "plugin:event|listen": return eventId;
            case "plugin:event|unlisten": return;
            default: throw new Error(`Unexpected desktop command ${command}`);
          }
        },
      },
    });
  });
  await page.goto("/editor/?libraryTest=1");
  await page.getByRole("button", { name: "Open Library" }).click();
  const library = page.getByRole("main", { name: "Photo library" });

  await library.getByRole("button", { name: "broken.jpg" }).click();
  await library.getByRole("button", { name: "Open in Edit" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-test-library-message", "Could not open this image file.");
  await expect(library.getByRole("button", { name: "broken.jpg" })).toHaveAttribute("aria-pressed", "true");

  await library.getByRole("button", { name: "missing.jpg" }).click();
  await expect(library.getByRole("button", { name: "Export selection" })).toBeDisabled();
  await expect(library.getByRole("button", { name: "Pick photo" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(library.getByRole("button", { name: "Batch export" })).toBeEnabled();
});
