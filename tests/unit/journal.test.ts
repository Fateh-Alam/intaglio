import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

const script = resolve("scripts/changelog.mjs");
const first = {
  date: "2026-12-12", id: "example", area: "Files", kind: "Fixed",
  title: "Preserve the original", summary: "RAW imports retain the source.",
  details: ["Reopen the file to check."], commits: [],
};
let cwd: string;
// Keep the temporary history isolated even when a Git hook launches the tests.
const env = { ...process.env };
for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
const git = (...args: string[]) => execFileSync("git", [
  "-c", "user.name=Journal test", "-c", "user.email=test@example.invalid",
  "-c", "commit.gpgSign=false", "-c", "core.hooksPath=/dev/null", ...args,
], { cwd, env, encoding: "utf8" }).trim();
const write = (path: string, value: string) => writeFileSync(resolve(cwd, path), value);
const save = (entries = [first]) => write("docs/journal.json", JSON.stringify({ drafts: [], entries }));
const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: "utf8" });
function commit() {
  git("add", ".");
  git("commit", "-qm", "Fixture");
  return git("rev-parse", "HEAD");
}

beforeEach(() => {
  cwd = mkdtempSync(resolve(tmpdir(), "silvergrain-journal-"));
  mkdirSync(resolve(cwd, "docs"));
  mkdirSync(resolve(cwd, "app"));
  save();
  expect(run().status).toBe(0);
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

test("rejects stale Markdown, repeated permalinks, impossible dates and unsupported release labels", () => {
  save([{ ...first, title: "New title" }]);
  expect(run("--check").stderr).toContain("out of date");
  save([first, first]);
  expect(run().stderr).toContain("repeated journal ID");
  save([{ ...first, date: "2026-02-30" }]);
  expect(run().stderr).toContain("Invalid date");
  save([{ ...first, kind: "Release" }]);
  expect(run().stderr).toContain("published builds");
});

test("local and CI checks require a note for code, preserve old links and allow related edits", () => {
  git("init", "-q");
  const base = commit();
  write("docs/guide.md", "An explanation");
  expect(run("--working").status).toBe(0);
  write("app/change.ts", "export const updated = true;");
  expect(run("--working").stderr).toContain("Update docs/journal.json");
  git("add", "app/change.ts");
  expect(run("--working").status).toBe(1);
  commit();
  expect(run("--check", "--since", base).stderr).toContain("Update docs/journal.json");
  save([{ ...first, id: "new-link" }]);
  expect(run().status).toBe(0);
  expect(run("--working").stderr).toContain("Keep existing Journal links");
  save([{ ...first, details: [...first.details, "Batch imports use the same fix."] }]);
  expect(run().status).toBe(0);
  commit();
  expect(run("--check", "--since", base).status).toBe(0);
});
