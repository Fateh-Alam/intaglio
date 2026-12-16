# Privacy and Offline Operation

Silvergrain edits locally. Photographs, RAW files, local recipes, projects, LUTs, uploaded fonts and exports stay on your device.

Recipe Shelf uses the network when you choose to browse, publish, report or withdraw a recipe. Publishing requires confirmation and sends the box design, title, byline, global grade and optional parent ID. These fields remain public until withdrawal. Keep the private removal key. Only its hash is saved on the server. The app tries to remember the key on this device. Copies downloaded or remixed by others can remain after withdrawal. The service limits writes with an hourly address digest. Cloudflare may retain request and error telemetry.

The Serwist/Turbopack-generated service worker precaches the shell, editor routes, built-in fonts, icons, sample, versioned Next chunks, and bundled RAW WASM. It runtime-caches only same-origin application navigation. User photographs, projects, recipes, LUT/font uploads, and exports are never request URLs and are excluded from the generated asset manifest by extension. Atomic revisions install before activation; failed installs leave the previous working shell intact, and clients receive an update prompt.

Opening a photo creates a recovery copy in this browser profile’s local IndexedDB. It includes the original, edit settings, and embedded assets. **Saved on this device** appears once the checkpoint is committed. Choose **Continue editing** after a restart or **Discard** to remove that copy. Clearing site data also removes recovery copies. Save a portable `.silvergrain` project for a separate backup.

Offline support begins after one complete successful online load. Portable-save creation checks quota and usable origin-private file storage before processing large projects, then reports a size-specific recovery path when Private Browsing or insufficient storage prevents the operation. The 1 GB statement remains a qualification target until the documented stress gate passes in supported real browsers.

## macOS app

The Mac app loads the editor from inside the app bundle and edits offline. Alongside the optional Recipe Shelf, the Mac app checks for updates at most once a day when automatic checks are enabled and whenever someone chooses **Silvergrain → Check for Updates…**. The check downloads `latest.json` from the project's public GitHub releases, so GitHub sees the request's IP address and the app's user agent. No photographs, edits, file names or identifiers are sent. An update installs only after the person clicks **Install and Restart**, and only if its signature matches the update key built into the app.

The app keeps two small files in `~/Library/Application Support/com.fatehalam.etch/`: `recent.json` (paths for File → Open Recent; **Clear Menu** empties it) and `last-update-check` (a timestamp).
