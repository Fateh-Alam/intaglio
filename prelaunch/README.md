# Silvergrain prelaunch

The `silvergrain-prelaunch` Worker handles the route `silvergrain.fatehalam.com/*`. The full Silvergrain website stays on its original Worker and custom domain. Removing the prelaunch route in Cloudflare restores the website without rebuilding or publishing the editor. The legacy Etch recovery origin has its own route.

## Title frame

Silvergrain’s engraved SG plate registers over the amber negative beside “Light, held in silver.” Replay repeats the exposure. The footer carries the private invitation. The poster bundles the same film-counter game, projection and encrypted keepsake as the main website. Reduced-motion visitors get the developed frame and can read the unlocked letter immediately.

The built-in image generator supplied the artwork using this brief:

Cinematic studio still life, very wide landscape 16:9. A single tangible strip of exposed 35mm photographic negative film unspools into one monumental, twisting open loop suspended against almost black graphite. The sculptural loop occupies the RIGHT two thirds, curling from the bottom right up over the upper right and dipping back towards center. Low three-quarter camera closeup. Dramatic, angular chiaroscuro: a narrow warm safelight passing THROUGH the translucent burnt sienna amber emulsion, almost molten copper along the bends, balanced by cool silvery glints on the sharp cellulose edges, restrained real analog grain, dusty tiny scratches. Accurate regular tiny sprocket holes on both long edges, subtle readable rectangular photographic frames containing very faint inverted mountain landscapes in the emulsion. Sophisticated large-format optical product photography on a soundstage. Show layered folds and crisp physical reflections with a strand fading out of focus. The leftmost 36 percent is empty soft black, no prominent object; do not use flat orange backdrop. Bold single-subject frame, confident luxurious analog darkroom poster. No words, logo, typography, watermark or graphics. Background uninterrupted near black.

## Routing and release

For a production release, run `node scripts/seal-keepsake.mjs --from-sealed /path/to/seal.bin` from the repository root. This installs the existing encrypted roll into both Workers’ asset directories. Git ignores these copies. To author a new roll from the local private source, run the same script without arguments.

Run `pnpm exec wrangler dev --config prelaunch/wrangler.jsonc --host 127.0.0.1` from the repository root to preview. The loopback host keeps the production HTTPS upgrade out of local HTTP tests. Publish just the teaser with `pnpm exec wrangler deploy --config prelaunch/wrangler.jsonc`.

The only public application endpoint served through the prelaunch route is the exact HTTPS path `/api/editions` on the canonical host. The SITE service binding forwards it to the Silvergrain Worker so that the Mac app can publish, load, report and withdraw editions. Recipe links can be pasted into the app during prelaunch. The website’s Recipe Shelf page still goes to the poster.

The root serves the title frame. Page requests to other paths receive an uncached temporary redirect. Both service-worker update URLs serve a network-first bridge for previously installed browsers. It retains browser storage and can read the existing offline caches during an outage. Tabs already editing may still fetch build chunks and RAW codecs. Removing the route also restores both original service-worker update URLs.

The live route takes precedence over the application's custom domain. [Cloudflare route matching](https://developers.cloudflare.com/workers/configuration/routing/routes/)
