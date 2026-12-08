import { defineConfig, devices } from "@playwright/test";

const externalServer = process.env.ETCH_TEST_BASE_URL;

export default defineConfig({
  testDir: "./tests/browser",
  globalSetup: "./tests/browser/global-setup.ts",
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL: externalServer ?? "http://127.0.0.1:3005", storageState: "test-results/.auth/seen-intro.json", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: externalServer ? undefined : { command: "pnpm exec next start -p 3005", url: "http://127.0.0.1:3005", reuseExistingServer: true, timeout: 120_000 },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
