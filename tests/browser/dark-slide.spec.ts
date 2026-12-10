import { createCipheriv, pbkdf2Sync, randomBytes } from "node:crypto";
import { test, expect } from "@playwright/test";

// Exercise the browser decryption path with an independent test roll.
function testRoll(code: string) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const header = Buffer.alloc(36);
  header.write("SGK1"); header.writeUInt32BE(1000, 4); salt.copy(header, 8); iv.copy(header, 24);
  const cipher = createCipheriv("aes-256-gcm", pbkdf2Sync(code, salt, 1000, 32, "sha256"), iv);
  const note = { lines: ["The original print."], closing: "The original closing.", dedication: ["A new dedication."] };
  return Buffer.concat([header, cipher.update(JSON.stringify(note)), cipher.final(), cipher.getAuthTag()]);
}

test("the six film frames can be corrected, unlocked, replayed, and closed", async ({ page }) => {
  const code = "012347";
  await page.route("**/first-light/seal.bin*", route => route.fulfill({ body: testRoll(code), contentType: "application/octet-stream" }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/changelog");
  const invite = page.getByRole("button", { name: "If you're who I think you are, click here." });
  await invite.click();
  const room = page.getByRole("dialog");
  await expect(room.getByRole("heading", { name: "A roll for one." })).toBeFocused();
  await page.keyboard.type("012348");
  await expect(room.getByRole("status").filter({ hasText: "Blank negative" })).toBeVisible();
  await room.getByRole("button", { name: "Frame 6, digit 8" }).click();
  await room.getByRole("button", { name: "Decrease counter" }).click();
  await room.getByRole("button", { name: "Develop roll" }).click();
  await expect(room.locator("canvas")).toBeVisible();
  await room.getByRole("button", { name: "Read the letter" }).click();
  await expect(room.getByRole("heading", { name: "For you." })).toBeFocused();
  await expect(room.getByText("The original print.")).toBeVisible();
  await expect(room.getByText("A new dedication.")).toBeVisible();
  await room.getByRole("button", { name: "Replay the reveal" }).click();
  await expect(room.locator("canvas")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(room.getByText("The original closing.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(invite).toBeFocused();
});
