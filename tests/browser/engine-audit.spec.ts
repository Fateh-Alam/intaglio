import { expect, test } from "@playwright/test";

/**
 * Findings the sweep reports that are the intended behaviour of a control,
 * not defects. Each entry names the control and the finding it may raise.
 */
const EXPECTED: ReadonlyArray<[control: RegExp, finding: RegExp, why: string]> = [
  [/^brightness$/, /crushes the grey ramp/, "±5 EV clips most of a ramp by design"],
  [/^(lensDistortion|keystone[HV]|anamorphicDistortion|rotate|zoom)$/, /tints neutral greys/, "geometry moves coloured bands into the grey row"],
  [/^grain$/, /reverses tonal order/, "grain is noise"],
  [/^(vignette|halation|halationThreshold|halationRadius)$/, /reverses tonal order/, "spatial darkening or glow spill lands on the ramp"],
  [/^fx\.warhol\.(size|detail)$/, /jumps abruptly/, "panel count and tonal bands are discrete"],
  [/^fx\.studio-frame\./, /jumps abruptly/, "layouts are discrete"],
  [/^fx\.diffuse\.detail$/, /changes nothing visible/, "cell size scales with resolution; under 2px on the 240px chart"],
];

test("every control responds, stays neutral at rest and keeps tonal order", async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  test.skip(testInfo.project.name !== "chromium", "One engine is enough for the sweep; parity has its own test.");
  await page.goto("/engine-audit");
  await expect(page.getByTestId("audit-done")).toBeVisible({ timeout: 220_000 });
  const reports = await page.evaluate(() => window.__engineAudit!.reports.map(({ id, label, findings }) => ({ id, label, findings })));
  expect(reports.length).toBeGreaterThan(500);
  const unexpected = reports.flatMap(({ id, label, findings }) =>
    findings.filter((finding) => !EXPECTED.some(([control, pattern]) => control.test(id) && pattern.test(finding))).map((finding) => `${label} (${id}): ${finding}`));
  expect(unexpected, unexpected.join("\n")).toEqual([]);
});
