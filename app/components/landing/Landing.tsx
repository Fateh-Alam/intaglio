import { SilvergrainMark } from "../brand/SilvergrainMark";
import { SiteFooter, SiteHeader } from "../brand/SiteChrome";
import { EFFECTS } from "../../editor/effects/catalog";
import { STOCKS } from "../../editor/onboarding/chapters";
import { version } from "../../../package.json";
import { PressProof } from "./PressProof";
import { LiveFilm } from "./LiveFilm";
import { LiveLibrary } from "./LiveLibrary";
import "./silvergrain-landing.css";

const RELEASES = "https://github.com/Fateh-Alam/intaglio/releases";

const NUMBERS: ReadonlyArray<[string, string]> = [
  [String(STOCKS.length), "film stocks"],
  [String(EFFECTS.length), "creative effects"],
  ["2", "interfaces, Glitch and Deadass"],
  ["5", "ways to inspect light and colour in Scopes"],
  ["0", "accounts needed to edit"],
];

const INDEX: ReadonlyArray<{ title: string; items: string[] }> = [
  { title: "Develop", items: ["Supported RAW files on Mac, JPEG, PNG and WebP", "Exposure across ±5 stops", "Contrast, highlights, shadows, whites, blacks", "Protect highlights", "Temperature and tint", "Vibrance and saturation", "Clarity and dehaze", "Edge-aware noise reduction", "Sharpening"] },
  { title: "Colour", items: ["Eight-band colour mixer in perceptual OKLCh", "Skin protection", "Three-way colour wheels with balance", "Master and RGB tone curves", "Film toe, shoulder and density", "Colour crossover", "Match colour to a reference photo", "Import .cube LUTs", "Bake your grade into a LUT"] },
  { title: "Local", items: ["Radial, linear and brush masks", "Luminance and colour-range masks", "Select an object by colour and edge", "Depth masks from grayscale maps", "Add, subtract and intersect parts", "Light-only curves inside a mask", "Pressure-sensitive brush", "Coverage overlay", "Local clarity, dehaze, noise reduction and sharpening"] },
  { title: "Film and optics", items: [`${STOCKS.length} modeled film stocks`, "Grain that follows tone", "Halation and bloom", "Directional light with shine and rim", "Anamorphic streaks", "Colour fringing", "Vignette", "Lens distortion and keystone", "Crop, aspect and straighten"] },
  { title: "Creative", items: [`${EFFECTS.length} effects in ${new Set(EFFECTS.map((effect) => effect.group)).size} families`, "Stack, reorder and hide", "Apply an effect to a mask", "Your own palettes", "Playground, Time Brush and full-screen Darkroom", "Film Vault, Contact Sheet and Blind Date", "Animated phase", "Export animated effects as MP4"] },
  { title: "Words", items: ["Editable titles, captions and stickers", "Watermarks", "Embed your own fonts"] },
  { title: "Inspect", items: ["Live histogram you can detach", "Luma and RGB waveforms", "RGB parade and vectorscope", "Check every pixel for clipping", "True one-to-one loupe", "Focus peaking", "Before and after, side by side", "Clipping warnings"] },
  { title: "Workflow", items: ["Node grade graph you can reorder", "Scrub through history in Time Machine", "Snapshots, versions and virtual copies", "Command bar", "Lightroom-style shortcuts", "Portable look recipes", "Collectible boxes in Recipe Press", "Publish and remix on the Recipe Shelf", "Print a Pocket Zine on A4", "Projects that embed their originals", "Proof sheets", "Batch and carousel export", "WebGPU export on compatible browsers", "Local draft recovery"] },
];

const PRINCIPLES: ReadonlyArray<[string, string]> = [
  ["Maths, no AI.", "A curve maps one tone to another. A mask sets where it applies. Silvergrain uses image processing you can adjust by hand."],
  ["Your photos stay here.", "Editing happens on your device. Publishing is optional. The Recipe Shelf shares a look and its cover design using Firebird in place of your photo."],
  ["Two ways to work.", "Glitch gives the controls weight and a bit of mischief. Deadass keeps them flat and quiet. Switch in Settings without losing your edit."],
  ["Keep the original.", "A .silvergrain project keeps the photograph and the edits together. Save a .slvr recipe to bring the look to your next frame."],
];

const SHORTCUTS: ReadonlyArray<[string, string]> = [
  ["\\", "Before / after"], ["R", "Crop & straighten"], ["Z", "Fit / 100%"], ["J", "Clipping"], ["M", "Masks"], ["⌘Z", "Undo"],
];

export function Landing() {
  return (
    <div className="sg-landing">
      <SiteHeader />

      <main>
        <LiveFilm />

        <section className="sg-numbers" aria-label="At a glance">
          {NUMBERS.map(([value, label]) => (
            <div key={label}><strong>{value}</strong><span>{label}</span></div>
          ))}
        </section>

        <PressProof />

        <section id="library" className="sg-print-section">
          <h2 className="sg-title">The film library.</h2>
          <p className="sg-lede">One photograph, developed on this device as you scroll. Open a proof to compare it with the original, then try the technique in the darkroom.</p>
          <LiveLibrary />
        </section>

        <section id="everything" className="sg-print-section">
          <h2 className="sg-title">Darkroom tools.</h2>
          <p className="sg-lede">Start with the whole frame, then shape light and colour in one area at a time. The <a href="/guide" className="sg-text-link">Silvergrain Guide</a> walks you through each tool on a sample photo.</p>
          <div className="sg-index">
            {INDEX.map((group) => (
              <div key={group.title} className="sg-index-group">
                <h3>{group.title}</h3>
                <ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
            ))}
          </div>
          <div className="sg-shortcuts">
            <h3>Your muscle memory already works here.</h3>
            <ul>{SHORTCUTS.map(([key, label]) => <li key={label}><kbd>{key}</kbd>{label}</li>)}</ul>
          </div>
        </section>

        <section id="principles" className="sg-print-section sg-principles">
          <h2 className="sg-title">Light, held in silver.<br />Held by you.</h2>
          <div className="sg-principle-grid">
            {PRINCIPLES.map(([title, body]) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="mac" className="sg-print-section sg-mac" aria-labelledby="mac-title">
          <div className="sg-mac-copy">
            <p className="sg-kicker">Silvergrain for Mac</p>
            <h2 id="mac-title" className="sg-title">The darkroom.<br />Native Metal.</h2>
            <p className="sg-lede">Use Metal to develop supported RAW files, blend exposures through a mask and render a batch at full resolution. Finish in Display P3 or check HDR highlights on a compatible Mac.</p>
            <ul className="sg-chips"><li>Metal export</li><li>Camera depth</li><li>Double Exposure</li><li>Film Stock builder</li><li>Motion Prints</li><li>16-bit PNG</li></ul>
            <p className="sg-mac-status">Apple silicon · macOS 13 or later · Release candidate {version}</p>
            <div className="sg-film-cta">
              <a className="sg-button sg-button-primary" href={`${RELEASES}/download/v${version}/Silvergrain_${version}_aarch64.dmg`}>Download for Mac <span aria-hidden>↓</span></a>
              <a className="sg-button" href={`${RELEASES}/tag/v${version}`}>Release notes</a>
            </div>
            <p className="sg-download-note">This build is ad hoc signed and has no Apple notarisation. Already installed? Choose Check for Updates in Silvergrain.</p>
          </div>
          <div className="sg-mac-mark" aria-hidden><SilvergrainMark size={260} /></div>
        </section>


      </main>

      <SiteFooter />
    </div>
  );
}
