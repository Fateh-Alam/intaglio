# Silvergrain changelog

The editor began as Nyvarra Studio and passed through Ormond, Intaglio and Etch. The names and file formats below belong to their time.

Dates follow development in Asia/Karachi. Only entries with a GitHub release link record published builds. A candidate in the source tree can be ahead of the Mac downloads.

[Journal source](docs/journal.json) · [How to add a note](docs/CHANGELOG.md)

<!-- Generated from docs/journal.json by pnpm changelog. -->

[December 2026](#december-2026) · [November 2026](#november-2026) · [October 2026](#october-2026) · [July 2026](#july-2026) · [June 2026](#june-2026) · [December 2025](#december-2025)

## December 2026

### 2026-12-19 · Silvergrain rc.15 is here

**Mac · Release** · [v1.0.0-rc.15](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.15)

Choose Silvergrain → Check for Updates. Save larger edits, try a recipe on Firebird and turn a box over to find its maker’s mark.

- A project keeps the original, adjustments and layers together. If local recovery fails, use Save as Project and check that your copy finished saving before moving on.
- Large JPEGs with empty padding use less memory in the preview and during export. Silvergrain still saves every byte of the original.
- The Mac app published and withdrew a test recipe. The web editor downloaded a .slvr without the photograph and opened a credited remix.
- The updater verified the published archive. Separate copies of rc.13 and rc.14 upgraded at the original Etch and Silvergrain locations.
- This Apple silicon release requires macOS 13 or later. It has an ad hoc app signature and a signed update, without Apple notarisation.

Source · [084baaa](https://github.com/Fateh-Alam/intaglio/commit/084baaa790fd)

### 2026-12-19 · Take a whole edit with you

**Files · Changed**

Open a project from Finder or a compatible installed web editor. Larger projects travel in smaller pieces, and a failed ZIP save leaves your batch ready to try again.

- Silvergrain reads the project directory and verifies each asset before replacing your photo. The Mac stages large saves alongside their destination and checks the destination again before replacing it.
- Very large JPEGs with empty space after the picture use less memory in the preview and during export. Projects still keep every byte of the original.
- Opening a project from the operating system asks before replacing an active edit. If local recovery fails, save a project first. Cancelling RAW development leaves the current picture in place.
- Duplicate batch names follow the order you chose. Cancelling a folder export keeps finished files. Cancelling a ZIP before saving leaves the pictures ready to try again.
- Compare a published recipe with Firebird, review the credit and remix terms before sharing, and choose a reason when reporting an edition.
- Tilt a box up or focus it and press the up arrow to find one of six little marks underneath.
- The website adds a hands-on recipe box, comparisons and direct links to the Mac download. Both interfaces show the selected tool more clearly. First Light on Mac times its frames against the display.

### 2026-12-16 · Silvergrain After Hours is ready for Mac

**Mac · Release** · [v1.0.0-rc.14](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.14)

Choose Silvergrain → Check for Updates to install After Hours. Open a photo and choose File → After Hours to paint with history, play Blind Date or make a collectible recipe.

- Give the winner a box in Recipe Press. Print an eight-page Pocket Zine or share the look with a friend. Your photograph stays on your device.
- While the website shows its launch poster, open a link in the Mac app through Recipe Shelf → Open a shared recipe. To remix the look, choose Remix in Recipe Press.
- The Mac app published and removed a test edition on the live service. The web editor opened it, saved its .slvr and started a remix.
- The rc.13 updater verified the published archive. A disposable copy of rc.13 upgraded successfully at the legacy Etch path, and installation also passed under the Silvergrain name.
- This Apple silicon build requires macOS 13 or later. It uses a Silvergrain update signature and an ad hoc Mac signature without Apple notarisation.

Source · [400bcd1](https://github.com/Fateh-Alam/intaglio/commit/400bcd12f8e8)

### 2026-12-16 · Paint with history and give your edit a box

**Studio · Added**

After Hours brings Time Brush and its full-screen Darkroom, Blind Date, Recipe Press and the eight-page Pocket Zine to both editors. Save a collectible cover, print a one-cut A4 sheet or carry the box design in a recipe or project. A fresh print celebrates a successful export. First Light on Mac opens with a new scored clay sequence. New lessons and browser tests cover the workflows.

- In File → After Hours, scrub through earlier edits or paint them into the current picture. Press F in Time Brush for the Darkroom.
- Play Blind Date with four film stocks. Turn the winner into a box and fold an eight-page Pocket Zine from one sheet of A4.
- Publish a look from Recipe Press. Friends can paste the link into Recipe Shelf in the Mac app while the public website shows the launch poster.
- First Light opens with a new score and clay titles on Mac. Delete removes selected lettering and stickers. Undo brings them back.

Source · [61d8c2d](https://github.com/Fateh-Alam/intaglio/commit/61d8c2dd0974)

### 2026-12-16 · Publish and remix on the Recipe Shelf

**Web · Added**

Preview a public edition on Firebird, give it a byline and choose whether to publish. The website and editor can apply the look, download it as a .slvr or remix it with a link to the original. The new Worker stores validated settings and cover choices without photographs. Downloaded editions preserve local framing, masks and other photo layers. Tests cover publication, private fields, quotas and removal keys.

- A public edition contains the design, byline and global look. Firebird stands in for your photograph on the cover.
- Save the private removal key to withdraw an edition. Existing downloads and remixes survive removal.
- The prelaunch site forwards only the Recipe Shelf API to the editor. The public pages retain their launch poster. The updater checks use a simulated rc.13 installation.

Source · [61d8c2d](https://github.com/Fateh-Alam/intaglio/commit/61d8c2dd0974)

### 2026-12-16 · Reset a slider without highlighting its label

**Editing · Fixed**

Dragging or double-clicking controls in Glitch and Deadass no longer selects interface text. You can still select and copy values, lettering and guide text. Browser tests cover the Temperature reset and value field in both layouts.

- Double-click Temperature to reset the slider. Values, lettering and guide text stay selectable in both Glitch and Deadass.

Source · [6fd1e34](https://github.com/Fateh-Alam/intaglio/commit/6fd1e3498c6b)

### 2026-12-16 · Select a sticker, press Delete and get it back with Undo

**Editing · Changed**

Layers shows your actual words and stickers, with the frontmost item first. Select one on the photograph or in the list. Use the arrows to change its order.

- Delete and Backspace now remove selected lettering, captions and stickers. The Delete button works for title cards too. Locked items stay put and typing still edits individual letters.
- Open Studio on the web for Motion Prints and custom film stocks. Settings remembers your choices in this browser.
- In Glitch, Film Vault mounts saved recipes in numbered slides with colours from the photo. Revisit a previous roll in Playground or Shift-click the die for a Darkroom print.
- Hold the compare button in Contact Sheet to check a look against the current edit. Listen to the import, develop, save and export cues in Settings.
- On Mac, What’s new opens with the notes for your installed version. A new check confirms the version number and the first visible change.

### 2026-12-16 · Silvergrain for Mac with editable lettering and Contact Sheet

**Mac · Release** · [v1.0.0-rc.13](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.13)

Choose Check for Updates to install the new Text workspace, film comparisons and preview improvements.

- Create a sticker or film poster, or time a subtitle to a video. Save the layers in your project.
- Star films and recipes in Film Vault, compare five looks beside the current frame in Contact Sheet, or roll the die in Playground.
- Photo previews keep finer detail at different zoom levels. This build also improves text placement, glow and wide-colour exports.
- The public updater returned the signed archive byte for byte. The disk image and archive matched the published checksums. Disposable installations passed at both the Etch and Silvergrain paths.
- The Apple silicon build requires macOS 13 or later and uses an ad hoc Mac signature without Apple notarization.

Source · [ab71f8a](https://github.com/Fateh-Alam/intaglio/commit/ab71f8ab5999)

### 2026-12-15 · Type a sticker, set a poster or time a subtitle

**Editing · Added**

Open Text to put your own words in the hand-cut Firebird alphabet. Start with one of 48 stickers, 12 title cards or 16 posters and edit each part on the photograph.

- Change the shape, ink, rim and lettering. Save a sticker as a transparent PNG or keep the layers and uploaded fonts in a .silvergrain project.
- Import and edit SRT captions, scrub through cues and export a timed MP4 on devices with H.264 support. Text and watermark edits have undo history.
- Star stocks and recipes in Film Vault. Contact Sheet develops five alternatives beside your photo. Swap them, pick a frame and apply it in a single edit.
- Roll the die in Playground to try a Studio look. Roll again for another one or press Escape to keep what you had.
- Enable sound in Glitch for four short cues when you open a picture, develop a look, save a project or recipe, and export. Deadass stays quiet.

### 2026-12-15 · A closer match between the preview and the saved photo

**Editing · Fixed**

Balanced and Quality refine the image when you pause. Grain, glow and fine patterns keep more of their detail at smaller viewing sizes. Draft prioritises speed.

- The preview and export use the same crop for line breaks, curved lettering and watermarks. Translucent titles preserve their brightness in Display P3 and HDR PNG exports.
- Bloom now responds across its full tint range. Pixel patterns use steadier cell boundaries. The checks compare saved image pixels with the preview on Metal, WebGPU and WebGL.
- One slider gesture now creates one undo step even when the last movement and the release arrive together.
- Save as Project now keeps painted masks and undo history when you straighten a photo.
- Playground explains when Before or an unfinished crop hides your look. The exposure strip also keeps keyboard adjustments as it scrolls into view.

### 2026-12-14 · Silvergrain for Mac with Glitch and Deadass

**Mac · Release** · [v1.0.0-rc.12](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.12)

Choose Check for Updates to install the six-tab Settings window and the in-app Guide. Press ⌘, to switch interfaces, change the Dock icon or set export defaults.

- Choose Help → Surprise Me for a short lesson on Firebird. Practice changes stay separate from the open photograph.
- The download bar and Cancel button appear on subsequent updates. This update uses the interface already installed.
- The public updater returned the signed archive byte for byte. The disk image and archive matched the published checksums. Disposable installations passed at both the Etch and Silvergrain paths.
- The Apple silicon build requires macOS 13 or later and uses an ad hoc Mac signature without Apple notarization.

Source · [2e3a3ab](https://github.com/Fateh-Alam/intaglio/commit/2e3a3ab2203d)

### 2026-12-14 · Glitch, Deadass and a roll of the die

**Mac · Changed**

Choose Glitch or Deadass in Settings. Roll the die for a surprise lesson on Firebird.

- Six Settings tabs cover appearance, workspace, controls, export defaults, learning and updates. Set a default for new photos without changing an open edit.
- The local Guide, Studio tutorials, Shortcuts and What’s New stay in the editor. Compare treatments and pin practice steps beside your photo.
- Browse samples without reloading. Take the handbook offline with larger text, dark paper and a print layout. Cover checks at phone, tablet and desktop widths keep the aperture clear of the title.
- Choose automatic or manual update checks. Future updates show download progress and let you cancel before verification.

### 2026-12-14 · Silvergrain for Mac with twelve Dock icons

**Mac · Release** · [v1.0.0-rc.11](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.11)

Open Check for Updates to receive the renamed Mac app. Choose an icon in Silvergrain → Settings or press ⌘, to open the picker.

- New installations use Silvergrain.app. The signed updater replaces existing installations in place. Finder displays Silvergrain while the original folder path and application data stay intact.
- The update keeps the original verification key. The archive and disk image matched their published checksums. Disposable Mac installations passed the name, icon and signature checks at both paths.
- The Apple silicon build requires macOS 13 or later and uses an ad hoc Mac signature without Apple notarization.

Source · [714fe17](https://github.com/Fateh-Alam/intaglio/commit/714fe175614d)

### 2026-12-14 · Choose a Silvergrain Dock icon

**Mac · Changed**

Open Silvergrain → Settings or press ⌘, to choose one of twelve original designs. Change the Dock immediately and keep the selection for the next session.

- Finder uses the new Edgeprint icon. The app menu, update dialogs, new export names and built-in title templates now say Silvergrain. Older files and the signed update channel keep working.
- Use the arrow keys to switch designs. Reset to default restores Edgeprint. The app stores this choice on your Mac, outside your photos and recipes.
- The Mac build generates the native artwork and Settings previews from one catalog. Release checks cover icon loading and signed test installs at both old and new bundle paths.

### 2026-12-14 · Silvergrain in Check for Updates

**Mac · Release** · [v1.0.0-rc.10](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.10)

The Mac release candidate is available from Etch → Check for Updates. Save your project before you choose Install and Restart.

- First Light introduces the two interfaces. Try the eight Darkroom looks, adjust a grade, then save the original and the edit in one .silvergrain project.
- The published disk image is for Apple silicon Macs running macOS 13 or later. The application keeps its Etch name in Applications. It uses an ad hoc Mac signature without Apple notarization.
- The updater offered the signed archive to the rc.2 test client. The public manifest, archive and disk image matched the local build. The download test stopped before installation.

Source · [865c2b6](https://github.com/Fateh-Alam/intaglio/commit/865c2b60361f) · [268fa30](https://github.com/Fateh-Alam/intaglio/commit/268fa30e302d)

### 2026-12-14 · Personality and Deadass

**Studio · Added**

Follow Firebird from exposure to a signed print in First Light on Mac. Pick sculpted controls or a quieter workspace when the film ends.

- Watch it straight through with the original score, pause to explore a tool or jump to a chapter. The filmstrip stays ready between scenes. The web editor opens directly.
- Switch interfaces later without losing the photo, the grade or its history. Fine slider input, keyboard adjustments and reduced motion are available in both.
- Try Blue hour, Firebird or Aurora. Open the Guide from the toolbar or the File menu on smaller screens.
- On smaller windows, Compare interfaces stays above the import panel in Deadass. The start screen also describes offline use correctly on Mac. Browser checks cover a complete playthrough, sample exposure and the choice at the end.

### 2026-12-14 · Keep an edit or share the look

**Files · Changed**

Save as Project keeps the original and editable work together in a .silvergrain file. Use a .slvr recipe to apply chosen settings to another photo.

- Older Etch and Intaglio projects and looks still open. Projects keep Photo tools strokes, guides and extra frames. The save indicator stays clear of the File button.
- The Mac update keeps the Etch bundle identity and signed update channel. Test builds use separate preferences, skip update checks and leave file associations alone.
- Checks cover project and recipe round trips, switching interfaces, local fonts, update manifests and recovery.
- The Journal test now handles an empty draft list after integration.

### 2026-12-14 · Native processing and selections

**Editing · Added**

Metal renders stills and batches on Mac. Supported browser edits use WebGPU. Preview the encoded export and inspect highlights with the scopes.

- Adjust RAW white balance and highlight recovery. Work with 16-bit PNGs, Display P3 and HDR output. Bloom and halation stay aligned across tiles in large prints.
- Paint a mask on a layer or grade node. Use Edit order to follow the grade, or View nodes to work on parallel branches. Find retouching, depth blur, frequency separation, guided perspective, negative development, focus stacking and exposure merging in Photo tools.
- Photography brings 16 tools together, including Double Exposure on the web. Tune the film response, grain, border and halation. The character-based Noir recipe is now ASCII Noir.
- The guide covers masks, RAW, HDR and combining photos. Image comparisons and export tests check the browser and Metal renderers.

### 2026-12-14 · Compare photographic effects on your own picture

**Effects · Added**

Open Effects → Photography for twelve stackable effects and shortcuts to Film, Halation, Double Exposure and Text. Compare 36 styles on your photo before committing to one.

- Try Glow, Retrolux, Vintage, Black & White, HDR Scape, Drama, Noir and Grunge. HDR Scape brings out local contrast in a single exposure. The earlier character look is now listed as ASCII Noir.
- Under Studio looks, choose Darkroom for eight editable stacks. Try Winter Sun for soft amber light, Carbon Print for monochrome, or Night Train for a violet streak. The stacks keep your existing color and tone adjustments.
- Adjust each layer with four extra controls. Switch styles without losing the layer’s mask, caption or opacity. Try a spinning shutter, rough paper or a rounded frame.
- Change grain and halo under a film stock, compare three halation profiles, blend a second picture in nine ways on web and Mac, or add an Imprint, Cover line or Field note.
- The web and Mac renderers share style settings. Checks cover older projects, style previews, saved settings and reopening an edit.

### 2026-12-13 · Learn with the field guide

**Editing · Added**

Follow a lesson on your own photograph or experiment with the sample car. Adjust the light, compare films and explore individual layers in a Studio look.

- Search by tool or problem, work through six projects, save pages and track completed lessons on this device. Download the handbook to read or print offline.
- Open the book in the editor to follow one step at a time. Sample controls leave the current edit alone. The guide distinguishes Mac Studio tools from web features and explains which edits can be made locally with a mask.
- When recovering an older Etch edit, the guide and sample links keep you in the same browser session so you can return to your saved files.
- The guide and film library share the same small preview renderer. Automated checks cover catalog entries, sample settings, navigation, guided practice and the downloadable handbook.

### 2026-12-13 · A year in the darkroom

**Web · Changed**

The Journal now reaches back to the first photo editor in December 2025. Search by tool, jump to a month or show only the Mac prereleases.

- Earlier formats keep their original names. Each entry distinguishes work on the editor from a published build.
- The website and repository changelog share one record. A check on pull requests and updates to main flags changes that need a note.
- During prelaunch, Journal links on the old recovery domain and Worker previews lead to Silvergrain’s coming-soon page. The recovery editor stays available.

### 2026-12-11 · A print you can expose

**Web · Added**

At the bottom of the site, move the exposure slider to develop five strips of the same photograph. Watch the pale wall first, then look at the detail that comes through in the car.

- The cut-out SG mark acts as a negative. Its three passes also appear in the navigation and opening frame.
- The exposure strip responds to the arrow keys. Reduced motion keeps the same controls available. The public source packages personal assets separately.

Source · [7773cfe](https://github.com/Fateh-Alam/intaglio/commit/7773cfeeea90) · [09300be](https://github.com/Fateh-Alam/intaglio/commit/09300be7c698)

### 2026-12-10 · The new stamp on the frame

**Web · Changed**

Edgeprint gave Silvergrain its clipped corner, three punches and a condensed alphabet drawn for the darkroom.

- Graphite surrounds the photo. Silver, warm paper and selenium carry the lettering and controls across the site, icons and footer.
- The coming-soon page uses the same type as the editor. It has its own deployment, so seeing it doesn’t tell you which editor build is available.

Source · [eb2cf6d](https://github.com/Fateh-Alam/intaglio/commit/eb2cf6dd6571) · [da0b293](https://github.com/Fateh-Alam/intaglio/commit/da0b293f8b04) · [a62c8b1](https://github.com/Fateh-Alam/intaglio/commit/a62c8b16fa8a)

### 2026-12-08 · One photograph through the entire edit

**Web · Added**

The home page follows a green Firebird through the actual rendering engine. As you scroll, light, color and grain change on the same frame.

- The film library develops its previews on the device. The opening frame is also available before the interactive renderer starts.

Source · [e1d8ada](https://github.com/Fateh-Alam/intaglio/commit/e1d8ada60d68)

### 2026-12-08 · Meet Silvergrain

**Studio · Changed**

Etch became Silvergrain. First Light introduces the tools on a real photograph, and the new name leaves existing .etch projects and .etchlook recipes intact.

- The editor moved to the Silvergrain domain. The old address kept its own recovery path because browsers store each site’s local files separately.
- First Light can resume a private session in the same tab after a reload.

Source · [3536319](https://github.com/Fateh-Alam/intaglio/commit/353631973a62) · [5afbac5](https://github.com/Fateh-Alam/intaglio/commit/5afbac5c3492) · [c1c3d62](https://github.com/Fateh-Alam/intaglio/commit/c1c3d629dbba) · [b328b76](https://github.com/Fateh-Alam/intaglio/commit/b328b76348b4)

### 2026-12-08 · Whites stay in order

**Editing · Fixed**

Pulling Whites down could make the brightest part of a cloud darker than the gray beside it. The revised curve keeps brighter inputs brighter.

- Minimum Contrast preserves separation instead of flattening the whole frame to one gray. Vignette amount controls how dark the corners get.
- A chart exercises 584 controls through the renderer. The fixes cover both the web and native engines.

Source · [f7f616e](https://github.com/Fateh-Alam/intaglio/commit/f7f616eb7738)

### 2026-12-08 · Pick up a local edit after closing

**Files · Added**

A recovery copy keeps the photo, adjustments and embedded assets together on the device. Reopen the editor to resume it or remove the copy.

- Recovery belongs to that browser or Mac installation. Save a portable project before changing devices or clearing site data.
- The previous copy survives a failed save when storage fills up. This work is recorded in the 1.0.0-rc.9 candidate, which has no corresponding published Mac release in this history.

Source · [fb76586](https://github.com/Fateh-Alam/intaglio/commit/fb7658638185) · [63ccbe7](https://github.com/Fateh-Alam/intaglio/commit/63ccbe7740c1) · [0987f4c](https://github.com/Fateh-Alam/intaglio/commit/0987f4cb92b7)

### 2026-12-08 · Export after going offline

**Files · Fixed**

An online visit caches the editing tools and export codecs. On touch devices the finished file can be saved or shared without leaving the edit.

- The touch check follows the primary pointer on WebKit. Three-slide carousels can be saved in a single ZIP.
- The film-stock test now checks the confirmation for the stock it just saved.

Source · [fb76586](https://github.com/Fateh-Alam/intaglio/commit/fb7658638185) · [9fb232b](https://github.com/Fateh-Alam/intaglio/commit/9fb232bca1b8) · [bfb5ebf](https://github.com/Fateh-Alam/intaglio/commit/bfb5ebfde6bf)

### 2026-12-08 · Batch export stays. The catalog goes.

**Mac · Removed**

The rc.9 candidate removed folder cataloging, culling and star ratings. Photo folders and projects already on disk were left alone.

- Choose photos directly for a batch. Save the results as a ZIP or choose a destination folder on Mac.
- This supersedes the library described in the November rc.2 prerelease.

Source · [fb76586](https://github.com/Fateh-Alam/intaglio/commit/fb7658638185)

### 2026-12-05 · A separate build without the RAW decoder

**Files · Edition**

A GPLv3 branch of Etch was prepared for JPEG, PNG and WebP. Its import flow and offline package omit the camera RAW decoder.

- This was a separate source edition. The main editor retained support for compatible RAW files.

Source · [6b2e100](https://github.com/Fateh-Alam/intaglio/commit/6b2e100d8770)

## November 2026

### 2026-11-29 · Less work to open a RAW preview

**Files · Changed**

The conversion from developed camera data to a screen preview now takes fewer steps while preserving the resulting pixels.

- The original file and the higher-precision buffer used for the edit are kept separately from that preview.

Source · [b82c9ae](https://github.com/Fateh-Alam/intaglio/commit/b82c9ae706d7)

### 2026-11-29 · A smoother return to frame one

**Effects · Fixed**

The end of a looping Creative Effects movie now meets the start more smoothly. Repeating the clip makes the difference easiest to see.

- The adjustment affects timing at the loop boundary when exporting an animated still to MP4.

Source · [5114035](https://github.com/Fateh-Alam/intaglio/commit/511403500d45)

### 2026-11-28 · Paint motion into part of a still

**Effects · Added**

Creative Studio brought together motion prints, double exposures and custom film stocks. Brush over a reflection to move the water while the pavement stays still.

- Place a second photograph, set its blend and use a mask to control where it shows through. Projects carry the extra image.
- A stock can have its own grain in highlights and shadows, halo color and exposure shift.

Source · [3461a42](https://github.com/Fateh-Alam/intaglio/commit/3461a4201525)

### 2026-11-28 · A guided first session

**Mac · Changed**

Etch’s full-screen Mac walkthrough let you move through a lesson and try it in the editor. Its opening film used moving drops of oil that joined and separated.

- The first-launch film and app icon were redrawn. Follow-up work refined walkthrough controls, recovery in the then-current library and video export.

Source · [6f84928](https://github.com/Fateh-Alam/intaglio/commit/6f8492838d20) · [18b2100](https://github.com/Fateh-Alam/intaglio/commit/18b210080e72) · [236df2b](https://github.com/Fateh-Alam/intaglio/commit/236df2bf1993) · [e9f8790](https://github.com/Fateh-Alam/intaglio/commit/e9f87907c958)

### 2026-11-28 · Etch for Mac gains a photo library

**Mac · Prerelease** · [v1.0.0-rc.2](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.2)

The second Mac candidate added folder import, cached previews, keyboard culling and ratings. The library was later retired in the rc.9 development line.

- Select photos for batch export. Titles, Grade and the Effects sidebar came across from the web editor, with effect previews on the Metal canvas.
- Export H.264 movies to a chosen folder. If a name is already in use, Etch adds a number to protect the existing file.

Source · [596cc1e](https://github.com/Fateh-Alam/intaglio/commit/596cc1e4f2f4)

### 2026-11-27 · Keep the effect stack in sight

**Effects · Changed**

Applied effects moved above the catalog. You can check the order of the layers already on a photograph while browsing the next one.

- The separate catalog stays available beneath the active stack.

Source · [64e3679](https://github.com/Fateh-Alam/intaglio/commit/64e36792b785)

### 2026-11-27 · Comparisons on the native canvas

**Mac · Changed**

The Mac renderer keeps Before, split comparisons and saved versions on Metal. A snapshot captures the whole edited crop without the tools drawn over it.

- Zoomed tiles can use the 16-bit RAW buffer even for photos larger than one GPU texture. Mask handles stay usable as you zoom.
- The native path gained the display transform and 136 Creative Effects, including glyph and dithering work. Supported JPEG and PNG files with RGB profiles convert to sRGB.
- Resampling in linear light keeps fine edges from darkening. Straightening and lens corrections no longer smear the edges in WebKit. The Color Mixer fades its hue bands near neutral gray to avoid tinting it.
- The grain pattern uses integer math for consistent results across browsers. Saturated colors no longer turn the entire frame black when bloom or halation is enabled.
- Chromium and WebKit tests compare the native and web renderers. The local Cloudflare runtime now starts only in development, avoiding conflicts between test servers.

Source · [7b0953b](https://github.com/Fateh-Alam/intaglio/commit/7b0953bc74a9)

### 2026-11-27 · The first Etch for Mac candidate

**Mac · Prerelease** · [v1.0.0-rc.1](https://github.com/Fateh-Alam/intaglio/releases/tag/v1.0.0-rc.1)

The first Mac prerelease paired a Metal preview with tiled zoom, mask overlays, saved grading order and color-managed RGB input.

- Bloom and halation keep their spread at Fit, at 100% and in exports. Grain stays anchored to the photograph and softens when individual grains are too small to resolve.
- The native renderer follows saved grade order, overrides, bypass and opacity. The web path also received fixes for profile conversion and film-first grades.

Source · [1b45d1d](https://github.com/Fateh-Alam/intaglio/commit/1b45d1d37b9b)

### 2026-11-26 · Try an effect before adding it

**Effects · Changed**

Creative Effects moved into a dedicated sidebar. Hover over a thumbnail to see the treatment on your photograph before adding a layer.

- The editor tabs were reorganized and the catalog gained full-frame photographic previews that fill their squares.

Source · [ab75ef7](https://github.com/Fateh-Alam/intaglio/commit/ab75ef7d0143) · [3f27c9d](https://github.com/Fateh-Alam/intaglio/commit/3f27c9db1717) · [59b1a32](https://github.com/Fateh-Alam/intaglio/commit/59b1a32ff240) · [56d1a48](https://github.com/Fateh-Alam/intaglio/commit/56d1a48ab2c7)

### 2026-11-25 · A clean join at true size

**Editing · Fixed**

At 100% a rounding error could switch to the neighboring pixel halfway across the photo. The loupe now lines up the photo with whole device pixels.

- This removed a fine seam that could appear or disappear as the window moved or resized.

Source · [e6b458e](https://github.com/Fateh-Alam/intaglio/commit/e6b458e57ba0)

### 2026-11-25 · The offline worker gets a stable address

**Web · Fixed**

Cloudflare began serving the editor’s service worker as a static file so the browser could load the offline shell consistently.

- This change concerns startup. The December work also added offline access to export codecs.

Source · [8236ef4](https://github.com/Fateh-Alam/intaglio/commit/8236ef4069d7)

### 2026-11-24 · Titles that stay where you put them

**Studio · Added**

A title dragged into place on a preview now lands in the same position on the finished photo. The same layout engine draws the preview, proofs, individual exports and batches.

- Build a frame from titles, captions, datelines and credits. Snap to the center, nudge with the keyboard and check line lengths against caption guides.
- Opening titles, location cards, posters and end credits adapt to the frame. Existing text settings migrate when the project opens.

Source · [6109353](https://github.com/Fateh-Alam/intaglio/commit/6109353cc11e)

### 2026-11-24 · Turn an animated photograph into an MP4

**Effects · Added**

The editor began rendering a cycle of animated effects frame by frame and encoding it on the device. The movie can include the same titles and watermark as a still.

- Choose a duration, frame rate and output size. Export requires a compatible H.264 encoder and won’t enlarge a smaller source.
- The video dependency was pinned and the retired text controls removed. This workflow starts with a still photograph.

Source · [fcdda53](https://github.com/Fateh-Alam/intaglio/commit/fcdda536aaf9) · [3de2f23](https://github.com/Fateh-Alam/intaglio/commit/3de2f232ae5a)

### 2026-11-24 · Grade joins the editing tabs

**Editing · Changed**

Grading moved beside the other editing tools. The Look panel put LUT import, photo matching and LUT creation on one row, with more room for the basic adjustments below.

- Changed sliders gained a visible ring. Menus became easier to read over bright photos.
- The histogram can be detached, moved or hidden. A follow-up fixed drift in its default and reset positions.

Source · [4b8ca99](https://github.com/Fateh-Alam/intaglio/commit/4b8ca99f9609) · [593c85b](https://github.com/Fateh-Alam/intaglio/commit/593c85ba5a93) · [6cdde04](https://github.com/Fateh-Alam/intaglio/commit/6cdde04ba017)

### 2026-11-24 · A desktop darkroom for the Mac

**Mac · Added**

Etch gained a Tauri shell with native open and save panels, menu commands, recent files and Finder support for projects, recipes and photographs.

- Signed update packages and an in-app update check were introduced. The release process distinguished the updater signature from Apple notarization.
- The native Rust engine and Metal viewport brought the web editing pipeline to Mac, from geometry, masks and film response to sharpening.

Source · [29ed6a6](https://github.com/Fateh-Alam/intaglio/commit/29ed6a652a0f) · [7b8f792](https://github.com/Fateh-Alam/intaglio/commit/7b8f7921bdf7)

### 2026-11-24 · Meet Etch

**Studio · Changed**

Intaglio became Etch. Projects took the .etch extension and recipes became .etchlook files. The editor kept support for the earlier .intaglio and .int V2 formats.

- Film looks gained new names. The interface, text presets, landing artwork, sharing images and accessibility details were revised together.
- The web configuration moved to the Etch domain and corrected the Cloudflare bindings.

Source · [acbb00f](https://github.com/Fateh-Alam/intaglio/commit/acbb00f294b7) · [e0a6d81](https://github.com/Fateh-Alam/intaglio/commit/e0a6d81b13da) · [8cba6a8](https://github.com/Fateh-Alam/intaglio/commit/8cba6a8c7bdf)

### 2026-11-24 · Controls that change the picture

**Editing · Fixed**

An audit found controls that did nothing, changed the wrong setting or stayed active where an option was unavailable. The affected controls and rendering passes were corrected together.

- Browser checks covered adjustments, color, effects and masks so the interface and the picture could be checked together.

Source · [91d0068](https://github.com/Fateh-Alam/intaglio/commit/91d00681c671)

### 2026-11-23 · Start with a real photograph

**Web · Changed**

The new opening page showed a before-and-after comparison and looks rendered from the sample photo. A direct link opened that same photo in the editor.

- The welcome screen accepted dropped photos and projects. Small-screen guidance, LUT Studio and the entrance to advanced grading were revised.

Source · [f7630f0](https://github.com/Fateh-Alam/intaglio/commit/f7630f0bec6f)

### 2026-11-18 · Inspect the actual pixels at 100%

**Editing · Added**

Press Z to switch between Fit and a true-size view. A navigator shows which part of the photograph you’re looking at, while the histogram and scopes still describe the whole image.

- The loupe renders a full-resolution tile with a margin for neighboring pixels. Whole-frame creative effects remain subject to the device’s texture limit.
- Zoom ranges from 25% to 800%. At 400% a grid helps distinguish individual pixels.

Source · [ae8c191](https://github.com/Fateh-Alam/intaglio/commit/ae8c191ba618)

### 2026-11-18 · A clearer view of the grade

**Editing · Fixed**

The node inspector now changes the same mixer values as the main editor. Selecting a mask points back to Masks, where coverage is actually controlled.

- The composite step shows its mask input. The node view opens around the selected step at a readable scale.

Source · [e034f26](https://github.com/Fateh-Alam/intaglio/commit/e034f26ed1eb)

### 2026-11-17 · Save the order of the edit

**Editing · Added**

The advanced Grade Graph began driving previews, proofs, exports and batches. Moving a color adjustment before or after a film look changes what that adjustment sees.

- Compare layers and nodes, bypass a step or reduce its opacity. Waveform and vectorscope views help judge brightness and color.
- LUT Studio can export color operations on a 33³ or 65³ grid and identifies spatial effects that a color lookup table cannot reproduce.

Source · [8ad7ffe](https://github.com/Fateh-Alam/intaglio/commit/8ad7ffebd889)

### 2026-11-17 · Straighten a horizon without losing the original

**Editing · Added**

Crop and Straighten gained an editable frame. The crop travels with the edit and can be revisited after more adjustments.

- The canvas, mask positions, proof sheet and export share the crop geometry.

Source · [4f9ab48](https://github.com/Fateh-Alam/intaglio/commit/4f9ab48bfaf0)

### 2026-11-17 · A catalog of creative effects

**Effects · Added**

A dedicated collection brought print textures, geometric distortions, signal treatments and finishing effects into the local renderer.

- Effects can be layered and saved with the edit. The preview and file export use the same effect settings.

Source · [45b9956](https://github.com/Fateh-Alam/intaglio/commit/45b995658c7e)

### 2026-11-17 · Paint a local adjustment and keep it on export

**Editing · Changed**

The Masks workspace combined drawing on the photo with controls for coverage and the adjustment inside it. The preview and output now use the same mask blend.

- The editor replaced separate brush and plate controls with a single mask panel, direct canvas tools and reusable brush textures.

Source · [c94ac84](https://github.com/Fateh-Alam/intaglio/commit/c94ac8463d9a)

## October 2026

### 2026-10-03 · Develop gets a dedicated workspace

**Editing · Changed**

A neutral surround puts the photograph between Looks and History on the left and the Develop controls on the right. A live RGB histogram follows the edit.

- Fine-drag a slider, type a number or double-click to reset. A drag now makes one undo step, and applying a recipe enters the same history.
- Before works without a saved snapshot. Split view, clipping warnings, guides and zoom gained a canvas toolbar. Straightening reaches 45° in either direction.
- Adjustment layers start from neutral settings so the global mixer and film response aren’t applied twice. Comparison and clipping overlays update after resizing.

Source · [bb4c467](https://github.com/Fateh-Alam/intaglio/commit/bb4c467a549f)

### 2026-10-03 · A project can carry its own ingredients

**Files · Changed**

The Intaglio 0.1.0 beta work introduced V2 ZIP projects and recipes. A project can carry the original, masks, overlays, look tables, fonts and export settings needed to reopen an edit.

- The IntaglioDocumentV2 format validates the edit graph, adjustment plates, brush strokes and asset references. Both .intaglio projects and .int recipes verify embedded files with checksums.
- Large saves check free space, hash data in chunks and use the browser’s private file system (OPFS) when available. Recovery errors explain what failed.
- Batch export writes a ZIP with a manifest and hashes. You can follow progress, cancel or retry. A Serwist offline shell tracks revisions of its assets.
- The still-photo beta retired video input, tethering, older pre-Intaglio formats and obsolete repair scripts. Beta qualification was still outstanding.

Source · [b0eda0e](https://github.com/Fateh-Alam/intaglio/commit/b0eda0e6e495)

### 2026-10-03 · One edit across previews, proofs and files

**Editing · Fixed**

The master tone curve had been ignored in some outputs. The rebuilt processing path carried curves, masks, text and watermarks through the same sequence for single images and batches.

- Curves use a 32-bit floating-point table and PCHIP interpolation to avoid overshooting control points. The renderer applies creative LUTs in display space with half-float precision. Palette Match and LUT Creator now embed their tables in projects.
- Supported RAW files are developed off the main thread. The renderer uses the 16-bit linear data instead of the 8-bit preview. The original stays intact.
- Fixed double color conversion, skewed rotation, distorted lens correction, idle redraws, histogram readings from the border and silent export failures.
- Overlapping render tiles are trimmed at their joins. Tests compare color differences (CIEDE2000), image structure (SSIM) and half-pixel alignment, and check neutral adjustments, identity LUTs and exported curves.

Source · [b0eda0e](https://github.com/Fateh-Alam/intaglio/commit/b0eda0e6e495)

### 2026-10-03 · A decision about how to edit

**Studio · Changed**

The roadmap committed the darkroom to hands-on photographic controls, local processing and advanced tools a beginner can learn.

- The product direction excludes AI editing and a command-line interface for photographers.

Source · [95399d6](https://github.com/Fateh-Alam/intaglio/commit/95399d609f62)

## July 2026

### 2026-07-27 · Recipes with adjustable strength

**Effects · Added**

The recipe engine brought several adjustments together under one intensity control, with limits on how far a recipe could push each setting.

- Separate passes handled film looks, color wheels, the color mixer and local layers. The editor gained grid guides, analysis tools and a dedicated export engine.
- Tabler icons, a font selector and revised text tools rounded out the interface.

Source · [6e0d8ba](https://github.com/Fateh-Alam/intaglio/commit/6e0d8ba0169a)

### 2026-07-27 · Bringing the Workers setup into the project

**Web · Changed**

The Cloudflare configuration joined the main codebase alongside the July editor changes.

- This records the two integrations into main. The later Etch domain work has its own entry.

Source · [b024357](https://github.com/Fateh-Alam/intaglio/commit/b024357cf6b2) · [6802ceb](https://github.com/Fateh-Alam/intaglio/commit/6802cebb4d9c)

### 2026-07-08 · Ormond becomes Intaglio

**Studio · Changed**

Intaglio split the editor into a canvas, tool strip, panels and toolbar. The rendering engine began processing a photograph in separate stages.

- Develop, halation, bloom, optical effects, sharpening and the display transform became distinct passes. Their order could now be inspected and changed in code.
- The project and recipe extensions became .intaglio and .int. The film library, tutorials and camera-inspired home page were rebuilt.

Source · [619dd7b](https://github.com/Fateh-Alam/intaglio/commit/619dd7b65f53)

### 2026-07-08 · Preparing the first Workers build

**Web · Changed**

The project added Cloudflare Workers configuration and revised its package and workspace settings.

- The build configuration was integrated into main on July 27.

Source · [f2b0345](https://github.com/Fateh-Alam/intaglio/commit/f2b0345c65cb) · [6293417](https://github.com/Fateh-Alam/intaglio/commit/6293417eb871) · [f8c1895](https://github.com/Fateh-Alam/intaglio/commit/f8c1895917e3) · [235b38b](https://github.com/Fateh-Alam/intaglio/commit/235b38b06296)

## June 2026

### 2026-06-25 · The Ormond darkroom

**Studio · Changed**

Nyvarra Studio became Ormond. A new session desk, film emulations and a collection of print recipes put the photograph at the center of the interface.

- The archive and recipe formats at this point were .ormond and .orm. The June editor could also read earlier Nyvarra files.
- Ormond added an installable app shell, document icons and a refreshed visual identity. Support for those early files changed during the October rebuild.

Source · [11957db](https://github.com/Fateh-Alam/intaglio/commit/11957dba46be)

## December 2025

### 2025-12-31 · More room for the photo on a phone

**Web · Changed**

Mobile controls could collapse over a full-screen preview. Tapping the photograph put the controls away, while an export button stayed on the frame.

- A small-screen notice explained which parts of the editor worked best on a larger display.

Source · [30c9109](https://github.com/Fateh-Alam/intaglio/commit/30c9109fe6e2) · [c245f02](https://github.com/Fateh-Alam/intaglio/commit/c245f02c7abf)

### 2025-12-31 · Halation, bloom and a color reference

**Effects · Added**

The Physics Update added a warm spill around bright edges and a softer glow around highlights. Palette Heist could sample a selected rectangle of a reference photograph.

- The 2.5.0 notes describe a floating reference, named history branches, a histogram tutorial, adjustable export size and quality, and a creator for .cube color tables.
- An early video preview could extract a still frame. The later editor removed that experiment. Today’s MP4 workflow animates a still.

Source · [a37a51b](https://github.com/Fateh-Alam/intaglio/commit/a37a51b4afc4)

### 2025-12-31 · The Cinematic Update

**Studio · Added**

Nyvarra Studio’s 2.0.0 notes paired a typography panel with brush, luminosity, linear and radial masks.

- Twelve text presets joined font selection, tracking, weight, italics, small caps and changes of case.
- Reusable sliders, selection menus and toggles replaced the early controls. Loading and build fixes accompanied the new layout.

Source · [113e483](https://github.com/Fateh-Alam/intaglio/commit/113e483374b1)

### 2025-12-23 · Curves, wheels and a way back

**Editing · Added**

The Creative Leap introduced separate RGB curves and three color wheels for shadows, midtones and highlights. Undo, redo and a split comparison made it easier to see what had changed.

- The original 1.0.0 Journal also recorded snapshots, distortion correction, perspective adjustments and tilt-shift blur. Brush masking and text overlays entered the editor.

Source · [bfb4156](https://github.com/Fateh-Alam/intaglio/commit/bfb4156c5549) · [4b2223b](https://github.com/Fateh-Alam/intaglio/commit/4b2223b11d08)

### 2025-12-20 · A framework security update

**Web · Fixed**

The first maintenance update patched the React Server Components dependencies used by the site.

- The fix and its lockfile update came together in the project’s first merged pull request.

Source · [0c5e586](https://github.com/Fateh-Alam/intaglio/commit/0c5e586e9407) · [c7271fb](https://github.com/Fateh-Alam/intaglio/commit/c7271fb01885)

### 2025-12-03 · The first photograph

**Studio · Added**

The repository began on December 3, 2025. By the end of that day, Nyvarra Studio could grade a photo in the browser, show its histogram and save a JPEG.

- The first editor included presets, .cube look tables, color transfer from a reference, grain and vignette. A preset could be saved as JSON.
- The project began as a Next.js application with an editor, a preset library and a sample photograph.

Source · [3118966](https://github.com/Fateh-Alam/intaglio/commit/3118966e52cc) · [9125a1b](https://github.com/Fateh-Alam/intaglio/commit/9125a1b4075d)
