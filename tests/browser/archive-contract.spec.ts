import { expect, test } from "@playwright/test";

test("large projects round-trip with disk staging or composite file ranges", async ({ page }, testInfo) => {
  test.slow();
  await page.goto("/archive-contract");
  const output = page.getByTestId("archive-contract-result");
  await expect(output).toHaveAttribute("data-status", /passed|failed/, { timeout: 120_000 });
  const result = JSON.parse(await output.textContent() || "{}") as { status: string; error?: string; evidence?: { restoredBytes: number; sourceBytes: number; archiveBytes: number; diskBackedFile: boolean; signature: string; usesOpfs: boolean } };
  expect(result.status, `${testInfo.project.name}: ${result.error}`).toBe("passed");
  expect(result.evidence?.diskBackedFile).toBe(result.evidence?.usesOpfs);
  expect(result.evidence?.sourceBytes).toBe(65 * 1024 * 1024);
  expect(result.evidence?.restoredBytes).toBe(result.evidence?.sourceBytes);
  expect(result.evidence?.archiveBytes).toBeGreaterThan(65 * 1024 * 1024);
  expect(result.evidence?.signature).toBe("504b0304");
});
