// Builds Silvergrain.app and the .dmg (`pnpm desktop:build`).
//
// With the update key present (~/.tauri/etch-updater.key, password in the
// macOS Keychain item "etch-updater-key"), it also signs the update archive
// and writes latest.json, ready to attach to a GitHub release. Without the
// key it still builds, just without update files.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { UPDATE_ARCHIVE, buildUpdateManifest, releaseAssetUrl } from "./lib/updateManifest.mjs";

const root = process.cwd();
const keyPath = process.env.ETCH_UPDATER_KEY ?? path.join(os.homedir(), ".tauri", "etch-updater.key");
const env = { ...process.env, CI: "true" }; // CI keeps the .dmg step from driving Finder.
// On macOS, the shell launcher clears DYLD_* before Cargo starts.
// Start the installed CLI with this Node binary and scope the LLVM lookup
// to the child process. The toolchain and system library paths stay intact.
const cli = path.join(root, "node_modules", "@tauri-apps", "cli", "tauri.js");
if (process.platform === "darwin") {
  const sysroot = execFileSync("rustc", ["--print", "sysroot"], { encoding: "utf8" }).trim();
  const lib = path.join(sysroot, "lib");
  if (existsSync(path.join(lib, "libLLVM.dylib"))) {
    env.DYLD_FALLBACK_LIBRARY_PATH = [lib, env.DYLD_FALLBACK_LIBRARY_PATH].filter(Boolean).join(path.delimiter);
  }
}
const args = [cli, "build"];
const candidate = process.argv.includes("--rc");
if (candidate || process.argv.includes("--preview")) {
  // Preview builds never read the private release key or access Keychain.
  const overlay = candidate ? "tauri.rc.conf.json" : "tauri.preview.conf.json";
  const preview = JSON.parse(readFileSync(path.join(root, "src-tauri", overlay), "utf8"));
  if (candidate) {
    const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
    if (preview.version !== version || !/-rc\.\d+$/.test(version)) {
      throw new Error("Keep the RC overlay and package version in sync.");
    }
    if (preview.identifier !== "com.fatehalam.silvergrain.rc" ||
        preview.plugins?.updater?.endpoints?.length !== 0 ||
        preview.bundle?.fileAssociations?.length !== 0 ||
        preview.bundle?.createUpdaterArtifacts !== false) {
      throw new Error("The test bundle must stay separate from production updates and file associations.");
    }
  } else if (process.argv.includes("--after-hours")) {
    preview.productName = "Silvergrain After Hours";
    preview.identifier = "com.fatehalam.silvergrain.afterhours";
  } else if (process.argv.includes("--lab")) {
    preview.productName = "Silvergrain Lab Preview";
    preview.identifier = "com.fatehalam.silvergrain.lab";
  }
  const local = spawnSync(process.execPath, [...args, "--bundles", candidate ? "app,dmg" : "app", "--config", JSON.stringify(preview)], { stdio: "inherit", env });
  process.exit(local.status ?? 1);
}

// Tauri installs updates in place. Finder treats a mismatched filename as a
// user rename, and only applies localized names to a matching display key.
// This gives Etch.app upgrades and new Silvergrain.app installs the same name.
// Preview identities remain independent.
if (process.platform === "darwin") {
  args.push("--config", JSON.stringify({ bundle: { macOS: {
    infoPlist: "Upgrade.plist",
    files: { "Resources/en.lproj/InfoPlist.strings": "Silvergrain.strings" },
  } } }));
}

const canSignUpdates = existsSync(keyPath);
if (canSignUpdates) {
  env.TAURI_SIGNING_PRIVATE_KEY = readFileSync(keyPath, "utf8");
  if (!env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
    try {
      env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = execFileSync("security", ["find-generic-password", "-s", "etch-updater-key", "-w"], { encoding: "utf8" }).trim();
    } catch {
      console.error('The update key needs its password: add the Keychain item "etch-updater-key" or set TAURI_SIGNING_PRIVATE_KEY_PASSWORD.');
      process.exit(1);
    }
  }
} else {
  console.warn(`No update key at ${keyPath}: building without update files.`);
  args.push("--config", JSON.stringify({ bundle: { createUpdaterArtifacts: false } }));
}

const build = spawnSync(process.execPath, args, { stdio: "inherit", env });
if (build.status !== 0) process.exit(build.status ?? 1);
if (!canSignUpdates) process.exit(0);

const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const bundleDir = path.join(root, "src-tauri", "target", "release", "bundle");
const signature = readFileSync(path.join(bundleDir, "macos", `${UPDATE_ARCHIVE}.sig`), "utf8");
const manifestPath = path.join(bundleDir, "latest.json");
writeFileSync(manifestPath, `${JSON.stringify(buildUpdateManifest({ version, signature, notes: process.env.ETCH_RELEASE_NOTES ?? "" }), null, 2)}\n`);

const dmg = path.join(bundleDir, "dmg", `Silvergrain_${version}_aarch64.dmg`);
// GitHub excludes prereleases from the /latest endpoint. Only opt in to
// distributing a candidate there when explicitly promoting it to all users.
const channel = process.argv.includes("--latest") ? " --latest" : version.includes("-rc.") ? " --prerelease" : "";
console.log(`
Release files for Silvergrain ${version}:
  ${dmg}
  ${path.join(bundleDir, "macos", UPDATE_ARCHIVE)}
  ${manifestPath}

After pushing the matching tag, publish the assets (archive at ${releaseAssetUrl(version)}).
Only GitHub Latest reaches Check for Updates:
  gh release create v${version} "${dmg}" "${path.join(bundleDir, "macos", UPDATE_ARCHIVE)}" "${manifestPath}"${channel} --verify-tag --title "Silvergrain for Mac ${version}" --notes "…"
`);
