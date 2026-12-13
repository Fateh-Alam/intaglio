# Mac preview checks

On 13 December 2026 all eight focused Rust tests passed locally on Apple Silicon. Five exercise single-file saves. Three check channel selection, timing and the updater protocol.

## Reproduce the tests

Use a Mac checkout with the JavaScript dependencies installed, Node on PATH and the Rust dependencies cached.

```sh
cargo test --offline --manifest-path src-tauri/Cargo.toml --lib -- atomic_save:: updates:: --test-threads=1
```

The updater integration test binds a temporary HTTP listener on 127.0.0.1 and disables proxies. The test-only mock app allows HTTP for that listener. Release transport settings stay unchanged.

## Preview isolation

A build registers the updater only for the release bundle identifier `com.fatehalam.etch` with debug assertions off. Other identifiers, including the Combined, Studio Preview and Photo Preview builds, skip scheduling, omit the menu item and return before checking manually. The Photo Preview overlay also clears the endpoint list and Finder file associations and disables update artifacts.

To build the local preview from the repository root, use `node scripts/desktop-build.mjs --preview`. Add `--lab` to build Silvergrain Lab Preview alongside Silvergrain Photo Preview with a separate identifier. The preview path skips private update keys and Keychain. Direct Node invocation keeps the current Rust toolchain’s LLVM directory available to rust-objcopy. A shell launcher had cleared the process-scoped library path on macOS.

## Signed update fixture

`scripts/preview-update-fixture.mjs` runs the installed Tauri CLI under a disposable home directory with a clean environment. It signs a small test payload with a fresh key and a version, calls the same manifest builder as the release script and substitutes a loopback archive URL. The temporary keys are discarded before the HTTP checks. The Tauri updater verifies the downloaded bytes against the signature. Its metadata parser runs independently of signature verification.

| Local response | Observed result |
| --- | --- |
| 204 No Content, or a manifest at the installed version | No update offered |
| 404, including a missing latest release | Feed unavailable, kept separate from a confirmed current version |
| Malformed JSON | Check failed |
| Valid newer manifest and matching signed payload | Download verified |
| Altered bytes or malformed signature | Verification failed |
| Changed version in the manifest and intact signed payload | Signed version mismatch |

These checks stop before installation. They do not verify the public feed, distribution credentials, a signed app archive, an upgrade, restart or rollback. Older signatures without version metadata were outside the test.

## Project and Photo tools saves

Projects, recipes and single copies share the native `save_file` command. Cancelling the sheet exits before any write. The command writes a hidden temporary file in the destination directory, flushes and syncs it, then replaces an existing ordinary file by rename or publishes a new file without clobbering a concurrent arrival. Open Recent updates only after a successful project save. Replacements preserve ordinary Unix permission bits. Symlinks, read-only files, empty input and detected concurrent changes are rejected.

The tests cover both new and replacement writes, a simulated write error, a concurrent save, Unix permissions and an abrupt child process exit mid-write. The old project remained intact and the next save succeeded. An abrupt exit may leave a hidden `.silvergrain-save-*` file. Normal errors clean up the staged file. The test uses a local filesystem and exercises the file writer directly. It does not establish power-loss durability, preservation of extended attributes or ACLs, coordination with external processes at the instant of rename, or browser download behavior.
