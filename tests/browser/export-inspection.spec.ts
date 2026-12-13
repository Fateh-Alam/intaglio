import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

for (const mode of ["Deadass", "Personality"]) {
  test(mode + " can inspect the encoded file and save those exact bytes", async ({ page }, info) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    if (mode === "Personality") {
      await page.addInitScript(() => localStorage.setItem("silvergrain:interface:1", JSON.stringify("tactile")));
    }
    await page.goto("/editor?sample=1");
    await page.getByRole("slider", { name: "Exposure", exact: true }).press("ArrowRight");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const settings = page.getByRole("dialog", { name: "Export Image" });
    const proof = page.getByRole("dialog", { name: "Export preview" });
    await settings.getByRole("button", { name: "JPG", exact: true }).click();
    await settings.getByRole("button", { name: /^0\.5[x×]$/ }).click();
    await settings.getByRole("button", { name: "Preview export" }).click();
    await expect(proof.getByText(/1000 × 1250 px/)).toBeVisible({ timeout: 25_000 });
    await proof.getByRole("button", { name: "Settings" }).click();
    await settings.getByRole("button", { name: /^1[x×]$/ }).click();
    await settings.getByRole("button", { name: "Preview export" }).click();
    await expect(proof.getByText(/2000 × 2500 px/)).toBeVisible({ timeout: 25_000 });
    const img = proof.getByRole("img", { name: "Rendered export" });
    const expected = await img.evaluate(async el => {
      const file = await fetch((el as HTMLImageElement).src);
      const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
    });
    await page.screenshot({ path: info.outputPath("proof-" + mode + ".png") });
    await proof.getByRole("button", { name: "100%", exact: true }).click();
    await expect.poll(() => img.evaluate(el => Math.round(el.getBoundingClientRect().width * devicePixelRatio))).toBe(2000);
    const download = page.waitForEvent("download");
    await proof.getByRole("button", { name: "Save this file" }).click();
    const bytes = await readFile((await (await download).path())!);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(expected);
    await expect(proof).toBeHidden();
    expect(errors).toEqual([]);
  });
}
