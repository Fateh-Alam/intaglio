# Personality and Deadass

## Try the same edit twice

On Mac, First Light runs on first launch and through Replay First Light. Choose Play film to follow the Firebird or Skip film to reach the style choice immediately. The website goes straight to the editor. Use the start screen’s Interface menu to compare controls on either platform.

Pick Personality and drag Exposure. Click the number and enter +0.35. Choose Deadass to check that the number and photograph stay put. In First Light, Edit this photo continues with those settings. Open a photo starts with your own file. Neither mode selection changes an existing document.

In an open document, use the current interface name at the top, search commands for “Switch to Personality” or “Switch to Deadass”, or use **View → Interface** on Mac. Your photograph, settings, history and current tool belong to one editor. A change in available space can refit the preview. Shift+F hides the panels.

- **Personality** has a task row beside the viewing area. On phones, Tools opens the extra tasks, View opens compare and zoom, and the grab handle and arrows change the height of the tool area. Click the current interface to switch on sound, change Mac trackpad feedback, or use a neutral surround for the tools.
- **Deadass** keeps the standard panels and sliders. The control feedback engine stays silent.
- **Exposure** has one white index line on a round thumb. Double-click to reset. Hold Option or Alt while dragging to refine. With the track focused, use arrow keys to nudge, Shift for larger steps, and Backspace to reset.
- **Proofs** compares several renders without changing history. Select and apply a variation to commit one edit. File → Proof sheet opens the larger comparison in either interface. Grain uses a centre detail at native scale and flags incompatible full-frame effects or overlays.
- **Export** lets you inspect the actual encoded file, including text and watermarks, before saving.

## Local builds

Use `pnpm build` and `pnpm exec next start -H 127.0.0.1 -p 3330` for the web preview. To run the interface tests against that server, use `ETCH_TEST_BASE_URL=http://127.0.0.1:3330 pnpm exec playwright test tests/browser/interfaces.spec.ts --workers=1`.

To build the isolated Mac release candidate, use `pnpm desktop:rc`. This reads `src-tauri/tauri.rc.conf.json`, runs the desktop export and produces an app and disk image. Run desktop and web builds separately. The candidate has a distinct identifier, no Finder file registration and no production updater. Keep its version in sync with package.json.

For a desktop-only test, serve `out` on loopback port 3496, open `/editor/?choose=1` and run the following from the checkout.

```sh
ETCH_TARGET=desktop SG_STATIC=1 ETCH_TEST_BASE_URL=http://127.0.0.1:3496 pnpm exec playwright test tests/browser/first-light.spec.ts tests/browser/interfaces.spec.ts --workers=1
```

Save as Project writes .silvergrain. A .slvr recipe carries the selected edit settings to another photo. Verify older .etch and .intaglio projects and .etchlook and .int recipes by opening copies, then save under new filenames.

## Integration notes

Keep interface state outside the project and document schemas. The local key `silvergrain:interface:1` accepts `tactile` or `classic`. The editor root owns the feedback context. New panels can use that context for interaction feedback and scope visual treatments to `[data-personality]`. Keep the photograph mounted while changing tools.

In this local combined checkout, the two interfaces share the Metal and WebGPU renderer, temperature limits, proof sheet, masks, grading and exports. Use **Tools → Photo tools** in Personality or **Edit → Photo tools** in either style. Search also opens a tool from any panel. On phones File holds the guide and search controls. The active project stays open when you save a separate retouched copy.
