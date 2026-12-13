// Local updater test fixture. Its caller provides a fresh, private working directory.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildUpdateManifest, UPDATE_ARCHIVE } from "./lib/updateManifest.mjs";

const cli = fileURLToPath(new URL("../node_modules/@tauri-apps/cli/tauri.js", import.meta.url));
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535 || process.cwd() !== process.env.HOME) {
  throw new Error("Run the local updater test from Cargo.");
}
function signer(...args) {
  const { status } = spawnSync(process.execPath, [cli, "signer", ...args], {
    env: { HOME: process.cwd(), PATH: process.env.PATH, CI: "true" },
    timeout: 20_000,
    stdio: "ignore",
  });
  if (status !== 0) throw new Error("Temporary Tauri signer failed during " + args[0]);
}

const version = "2.0.0";
const key = "preview-test.key";
writeFileSync(UPDATE_ARCHIVE, "Local updater verification fixture", { flag: "wx" });
signer("generate", "--ci", "--password", "", "--write-keys", key);
signer("sign", "--private-key-path", key, "--password", "", "--app-version", version, UPDATE_ARCHIVE);
const signature = readFileSync(UPDATE_ARCHIVE + ".sig", "utf8");
const manifest = buildUpdateManifest({ version, signature });
manifest.platforms["darwin-aarch64"].url = "http://127.0.0.1:" + port + "/" + UPDATE_ARCHIVE;
process.stdout.write(JSON.stringify({ pubkey: readFileSync(key + ".pub", "utf8").trim(), manifest }));
