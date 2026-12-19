# Silvergrain After Hours

Open a photo, then choose **File → After Hours**. You can also search for individual tools in the command bar. Glitch and Deadass use the same editing state. First Light and the ten-second scored title are restricted to desktop builds.

## Editing

- Time Machine previews actual history entries, including their earlier framing. Time Brush aligns the selected treatment with the current geometry. A fresh photograph gets three clearly labelled practice looks. Press F for the Darkroom and Escape to return.
- An applied brush pass becomes a transparent, movable Double Exposure asset in the project. Existing Double Exposure layers and enabled creative effects keep their stack. In those cases use Save PNG or send the painted print directly to Recipe Press. The brush output fits within 4096 px on desktop and 2048 px with touch controls.
- Blind Date starts with four film stocks. Two semifinals and a final decide the winner. Only accepting the result changes the photograph.
- A box has a title, a paper and ink choice, and a cover design. Local .slvr files and .silvergrain projects accept an optional recipeBox field. Older files still open. The PNG holds the rendered artwork. A recipe stores the design and reusable settings, without the photograph.
- Pocket Zine creates a one-sided A4 sheet with eight pages. Fold at the marks, open again, cut the dashed middle section only, fold lengthwise and push the ends together. Web can print directly. Both editors save a PDF or a PNG.

## Recipe Shelf

- Turn a box to inspect its cover. Choose **Compare on Firebird** and move the divider between the original and the published treatment. Drag left to see more of the recipe. Choose **Back to box** to return.
- **Use this look** applies the global treatment to the open photo. **Remix in Recipe Press** carries the original credit into a new box. You can also keep a local .slvr copy.
- Before publishing, choose a byline or leave the field blank for Anonymous. Your chosen byline appears publicly and in downloads. Changing it resets the permission checkbox. Publish only if you have permission to share the look and allow others to download, use and publish remixes. Keep your removal key private.
- To flag spam, a credit issue or an abusive title or byline, choose **Report**, select the concern and press **Send report**. A human reviews the edition. No photo, screenshot or free-text message is sent with the report.

## Two local processes for a sharing test

Use the pinned Node and pnpm versions. From the same checkout, start the loopback Worker with `pnpm dev:editions`. In another terminal run `NEXT_PUBLIC_EDITIONS_LOCAL=1 pnpm dev --hostname 127.0.0.1 --port 3458`. Visit [the local shelf](http://127.0.0.1:3458/recipes) or [open Recipe Press](http://127.0.0.1:3458/editor?sample=1&press=1). A local grade remains editable when the Worker is unavailable.

For a separate Mac preview, use `NEXT_PUBLIC_EDITIONS_LOCAL=1 pnpm desktop:after-hours`. The preview has its own identifier, no file associations and no production updater. Its sharing links require the local web server on 3458. Keep the local environment variable unset for a deployed site or distribution build.

Run `SG_TEST_LOCAL_EDITIONS=1 ETCH_TEST_BASE_URL=http://127.0.0.1:3458 pnpm exec playwright test after-hours.spec.ts --workers=1` to exercise the Worker with independent browser sessions. The publishing test only accepts loopback traffic and withdraws its test entries. Run the Time Brush and First Light specs separately. To test Mac onboarding, serve the static desktop export and set `ETCH_TARGET=desktop` and `ETCH_TEST_BASE_URL` accordingly.

## Public data and operations

The website Worker wraps the OpenNext handler. It routes only `/api/editions` to the Editions Durable Object. The binding and first SQLite migration are in wrangler.jsonc. Use the Cloudflare build when validating that integration. The prelaunch route is independent and must stay intact until launch. A plain Next process alone cannot serve the production database.

- Publication needs a confirmation. The editor builds a new public object from global controls. The Worker independently normalizes and validates it. The maximum request is 32 KiB. No public photo bytes are accepted. Everyone develops the cover locally using the bundled Firebird. Custom glyphs, source metadata, masks, uploaded LUTs, fonts, lettering, exposures, project history, graph and local file paths are excluded.
- A publication stores its design, byline, reusable look, public ID, time and optional parent ID. The byline is self-supplied. A remix copies the controls so it survives withdrawal of the original. Links to a withdrawn edition return a missing-edition message.
- A downloaded shelf recipe carries the publicEdition marker. Applying it keeps the destination photo’s crop, masks, extra exposure, lettering and local grading graph. If a parent has been withdrawn or lives on a different shelf, publishing a remix requires fresh consent to continue without a link.
- The publisher receives a private removal key once. Keep a backup. Only its hash is stored by the service. The editor also tries to remember the key in local storage. Anyone holding it can withdraw that edition. Removal leaves existing copies and remixes with their creators.
- The request quota uses a time-bucketed address digest. Publishing and reporting share a 20-write hourly allowance per address. Reports enter a private, manually reviewed queue. Withdrawal attempts have a separate quota. See [Recipe Shelf operations](SHELF_OPERATIONS.md) for the local dashboard, report handling, encrypted backups and recovery drills.
- Test locally before proposing a production migration. Preserve the launch gate, both site routes, service worker, existing updater channel and project associations.

During prelaunch, a copied link opens in Silvergrain via File → After Hours → Recipe Shelf → Open a shared recipe. The app takes just the edition ID and fetches it from Silvergrain. The public website still shows its launch poster.
