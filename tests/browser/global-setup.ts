import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { FullConfig } from "@playwright/test";

export const SEEN_INTRO_STATE = "test-results/.auth/seen-intro.json";

/** Most specs test the editor, not the first-run introduction, so mark it as seen. */
export default function globalSetup(config: FullConfig): void {
  const baseURL = config.projects[0]?.use.baseURL ?? "http://127.0.0.1:3005";
  mkdirSync(dirname(SEEN_INTRO_STATE), { recursive: true });
  writeFileSync(SEEN_INTRO_STATE, JSON.stringify({
    cookies: [],
    origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: "silvergrain:first-light:1", value: "1" }] }],
  }));
}
