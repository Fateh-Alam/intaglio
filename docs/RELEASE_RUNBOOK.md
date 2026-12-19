# Silvergrain release checks

## Local automated evidence

Run `pnpm qualify`, then record frozen-install, typecheck, lint, unit/render/archive tests, Next build, Chromium/WebKit browser and offline automation, and OpenNext build separately. A local pass does not prove actual Safari/Chrome, installed-app, or live behavior.

For archive evidence, record OPFS availability, reported quota, source/archive byte lengths, ZIP signature, whether the returned object is disk-backed, and peak process memory. The automated 65 MB Chromium probe is only an implementation gate; release still requires the 1 GB round-trip and restart/offline restore gate. A safe WebKit preflight rejection is not evidence that actual Safari supports large disk-backed creation.

## Browser and install evidence

Qualify current/previous Chrome and Safari on Apple Silicon. Record editor/graph/masks/archives/proofs/exports/batch, keyboard/accessibility, actual Safari WebDriver/manual behavior, Chrome installed PWA, Safari Add to Dock, complete network loss, restart, update without mixed chunks, and local-project preservation.

## Large project recovery

Start the local production Worker on 127.0.0.1 port 3460. Run one check at a time with several GB of free space. Chrome uses a disposable profile and defaults to Google Chrome Beta on Mac. Set CHROME_BETA for a different binary.

```sh
NEAR_MIB=3 node scripts/check-large-project.mjs chrome
node scripts/check-large-project.mjs chrome
node scripts/check-large-project.mjs webkit
```

The large run pads Firebird to 1,018 MiB, keeps a brush stroke, a title and the Aurora overlay, validates the stored original byte for byte by digest, restarts offline, and compares decoded PNG channels from both reopens. This measures project size independently of sensor resolution. Review the JSON in test-results/large-project. A successful online fallback after a failed offline start still counts as an offline failure.

The project format accepts up to 1 GiB including archive overhead. The settings manifest is limited to 64 MiB and the directory and checksum list to 16 MiB each. Storage quotas and temporary space can impose lower limits. In private WebKit stores that reject Blob values the recovery fallback accepts at most 64 MiB of changed media per checkpoint. Use Save as Project if local storage is unavailable.

## Cloudflare during prelaunch

1. Build and dry-run the silvergrain Worker using wrangler.jsonc. Keep the EDITIONS Durable Object, existing cache bucket and silvergrain prefix.
2. Follow [Shelf operations](SHELF_OPERATIONS.md) for operator checks and encrypted backups. Keep both credentials outside the repository.
3. Deploy the tested bundle with OpenNext. Check both the site and silvergrain-prelaunch Worker versions. The poster stays in place until launch approval.
4. Test the public recipe endpoint from the app. Check that editor, Recipe Shelf pages and Journal still redirect to the poster, and check the legacy recovery route.

## macOS app (Tauri shell)

Silvergrain is built from `src-tauri/` with `pnpm desktop:build` (roadmap §10, phase D1).

### Distribution without notarization (decided 2026-11-24)
Silvergrain ships outside the paid Apple Developer Program, so builds are **ad-hoc signed, not notarized** (`bundle.macOS.signingIdentity: "-"`). What that means:

- **First launch needs one extra step.** macOS blocks apps from unidentified developers. On macOS 15 and later: open Silvergrain, dismiss the warning, then **System Settings → Privacy & Security → Open Anyway**. The download page must show these steps with screenshots, in plain words, because this step is where a beginner gives up (roadmap rule 9).
- **After that, nothing changes.** Updates from the in-app updater are signed with Silvergrain's own update key (not Apple's), and files the app downloads itself aren't quarantined, so updates install without warnings.
- **Ad-hoc signatures change every build.** macOS may ask again for permissions it ties to the signature (for example, folder access) after an update. Keep anything that needs a permission optional.
- **No Mac App Store** for now. If a Developer ID becomes affordable later, add `APPLE_SIGNING_IDENTITY` and the notary credentials to the build environment; nothing else changes.

### Update key (keep it safe)
Updates are signed with Silvergrain's own key, not Apple's. Installed copies trust only this key, so:

- **Private key:** `~/.tauri/etch-updater.key`. **Password:** the macOS Keychain item `etch-updater-key`. Neither ever goes in the repository.
- **Back up both now**, together, somewhere other than this Mac (for example a password manager's secure note). If the key is lost, existing installs can never receive another update; people would have to download a new copy by hand.
- **If the key leaks**, someone could sign a fake update. Generate a new key, ship a release signed with the **old** key that switches the app to the new public key, then retire the old one.
- On another machine, put the key back at that path (or set `ETCH_UPDATER_KEY`) and the password in the Keychain (or set `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).

### Publishing a release
1. Bump `version` in `package.json` and record candidate changes in [the Journal source](journal.json). Run `pnpm changelog` and `pnpm changelog:check`. Once the build is published, verify its tag, assets and date and add the release entry as described in [the Journal guide](CHANGELOG.md).
2. Run `pnpm desktop:build` for a normal build. When explicitly promoting a candidate to everyone, use `pnpm desktop:build --latest` to print the corresponding GitHub command. This signs `Silvergrain.app.tar.gz` and writes `latest.json` if the update key is available. Keep the production identifier, update endpoint and verification key. The manifest points to the versioned Silvergrain archive. The separate `pnpm desktop:rc` build has no updater.
3. Run the release checks below, verify the exact commit, then push the matching tag and use the printed command. It uploads the `.dmg` (for new installs), `Silvergrain.app.tar.gz` and `latest.json` (for updates) to a release tagged `v<version>`.
4. Installed copies find it through `releases/latest/download/latest.json` within a day, or at once from **Check for Updates…**. A draft or pre-release isn't "latest", so mark the release as published only when it is ready.

### Release checks
- `codesign -dv src-tauri/target/release/bundle/macos/Silvergrain.app` shows `Signature=adhoc`.
- On a second Mac: download the `.dmg` from the release page, drag Silvergrain to Applications, follow the first-launch steps, and confirm it opens.
- Open a photo, edit, **Export** (native Save sheet writes the file), **Save Project** and reopen it by double-clicking it in Finder, open a JPEG with **Open With → Silvergrain**, use **File → Open Recent**, and drop a RAW file on the window.
- Every menu item works, and ⌘O/⌘S/⌘E/⌘Z fire once (not twice).
- The render contract matches Safari on the same machine.


### Verify a signed Mac update without installing it

From the repository root, keep the signed build under `src-tauri/target/release/bundle`. Run the first check before publishing and the second after GitHub marks the build Latest.

```sh
ETCH_CHECK_FEED=local cargo test --locked --manifest-path src-tauri/Cargo.toml --lib verify_release_download_without_installing -- --ignored
ETCH_CHECK_FEED=live cargo test --locked --manifest-path src-tauri/Cargo.toml --lib verify_release_download_without_installing -- --ignored
```

The local check substitutes loopback URLs for the GitHub URLs. The live check uses the production endpoint unchanged. Both checks use the Tauri updater with a simulated rc.14 installation and the production public key. The disposable installation test checks both the Etch and Silvergrain application paths. They check that the offered version, archive URL, signed version, signature and bytes match the local build. Installation and restart are separate checks.


### App identity and Dock artwork

Build the production app with `pnpm desktop:build`. The binary and new app are named Silvergrain. Preserve `com.fatehalam.etch`, the verification key and the established GitHub endpoint. The updater replaces a bundle in place and restarts using its new executable. Older installations retain their original filename. Finder localizes a bundle name only if the unlocalized display key matches the existing filename. The production build pairs `Upgrade.plist` with `Silvergrain.strings` for this reason. Never move an installation during an update.

Use `pnpm icons:mac` to rebuild the icon family. The first item in `src-tauri/app-icons.json` supplies the signed application icon. Other choices in Settings change the running Dock icon. Their identifiers persist in the per-application preferences. Finder always uses the signed artwork.

After signing, test the current archive against temporary legacy and new app paths. This exercises Tauri installation and checks both displayed names, signatures, executable and icon.

```sh
ETCH_CHECK_FEED=local cargo test --locked --manifest-path src-tauri/Cargo.toml --lib verify_release_install_in_disposable_bundles -- --ignored --nocapture
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib dock_icon_smoke -- --ignored
```
