import { SilvergrainMark } from "../brand/SilvergrainMark";
import { SiteFooter, SiteHeader } from "../brand/SiteChrome";
import { EFFECTS } from "../../editor/effects/catalog";
import { STOCKS } from "../../editor/onboarding/chapters";
import { auditControls } from "../../engine-audit/auditControls";
import { LiveFilm } from "./LiveFilm";
import { LiveLibrary } from "./LiveLibrary";
import "./silvergrain-landing.css";

const CONTROLS_TESTED = auditControls().length;

const NUMBERS: ReadonlyArray<[string, string]> = [
  [String(STOCKS.length), "film stocks"],
  [String(EFFECTS.length), "creative effects"],
  [String(CONTROLS_TESTED), "controls swept through the engine on every build"],
  ["5", "ways to inspect light and colour in Scopes"],
  ["0", "photos uploaded, ever"],
];

const INDEX: ReadonlyArray<{ title: string; items: string[] }> = [
  { title: "Develop", items: ["Camera RAW, JPEG, PNG and WebP", "Exposure across ±5 stops", "Contrast, highlights, shadows, whites, blacks", "Protect highlights", "Temperature and tint", "Vibrance and saturation", "Clarity and dehaze", "Edge-aware noise reduction", "Sharpening"] },
  { title: "Colour", items: ["Eight-band colour mixer in perceptual OKLCh", "Skin protection", "Three-way colour wheels with balance", "Master and RGB tone curves", "Film toe, shoulder and density", "Colour crossover", "Match colour to a reference photo", "Import .cube LUTs", "Bake your grade into a LUT"] },
  { title: "Local", items: ["Radial, linear and brush masks", "Luminance and colour-range masks", "Select an object by colour and edge", "Depth masks from grayscale maps", "Add, subtract and intersect parts", "Light-only curves inside a mask", "Pressure-sensitive brush", "Coverage overlay", "Local clarity, dehaze, noise reduction and sharpening"] },
  { title: "Film and optics", items: [`${STOCKS.length} modeled film stocks`, "Grain that follows tone", "Halation and bloom", "Directional light with shine and rim", "Anamorphic streaks", "Colour fringing", "Vignette", "Lens distortion and keystone", "Crop, aspect and straighten"] },
  { title: "Creative", items: [`${EFFECTS.length} effects in ${new Set(EFFECTS.map((effect) => effect.group)).size} families`, "Stack, reorder and hide", "Apply an effect to a mask", "Your own palettes", "Time Brush and full-screen Darkroom", "Blind Date film comparisons", "Animated phase", "Export animated effects as MP4"] },
  { title: "Words", items: ["Titles and captions with designed looks", "Watermarks", "Embed your own fonts"] },
  { title: "Inspect", items: ["Live histogram you can detach", "Luma and RGB waveforms", "RGB parade and vectorscope", "Check every pixel for clipping", "True one-to-one loupe", "Focus peaking", "Before and after, side by side", "Clipping warnings"] },
  { title: "Workflow", items: ["Node grade graph you can reorder", "Full history", "Snapshots, versions and virtual copies", "Command bar", "Lightroom-style shortcuts", "Portable look recipes", "Collectible boxes in Recipe Press", "Publish and remix on the Recipe Shelf", "Print a Pocket Zine on A4", "Projects that embed their originals", "Proof sheets", "Batch and carousel export", "WebGPU export on compatible browsers", "Edits recovered after a crash"] },
];

const PRINCIPLES: ReadonlyArray<[string, string]> = [
  ["No AI. Ever.", "Every pixel comes from classical image processing. Nothing is guessed or generated, so the same edit always gives the same photograph."],
  ["Your photos stay here.", "Your photographs are developed on your own device. They are never uploaded, and there is no account to make."],
  ["Every control is honest.", `If a slider is on screen, it changes pixels. Automated tests exercise ${CONTROLS_TESTED} controls and compare the preview with exported files.`],
  ["Yours, offline.", "Install it once and it opens without a connection. Projects and recipes are plain files you keep."],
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

        <section id="library" className="sg-section">
          <h2 className="sg-title">The film library.</h2>
          <p className="sg-lede">Every tile below is the sample photograph developed by Silvergrain&rsquo;s engine on this device as it scrolls into view. What you see is exactly what an export would give you.</p>
          <LiveLibrary />
        </section>

        <section id="everything" className="sg-section">
          <h2 className="sg-title">Darkroom tools.</h2>
          <p className="sg-lede">Pro depth with plain names. Every tool is one click from the photograph, and none of them is locked behind expertise.</p>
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

        <section id="principles" className="sg-section sg-principles">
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

        <section id="mac" className="sg-section sg-mac" aria-labelledby="mac-title">
          <div className="sg-mac-copy">
            <p className="sg-kicker">Silvergrain for Mac</p>
            <h2 id="mac-title" className="sg-title">The darkroom.<br />Native Metal.</h2>
            <p className="sg-lede">Use Metal to develop supported RAW files, blend exposures through a mask and render a batch at full resolution. Finish in Display P3 or check HDR highlights on a compatible Mac.</p>
            <ul className="sg-chips"><li>Metal export</li><li>Camera depth</li><li>Double Exposure</li><li>Film Stock builder</li><li>Motion Prints</li><li>16-bit PNG</li></ul>
            <p className="sg-mac-status">The Mac app is in testing. You can edit in the web darkroom today.</p>
          </div>
          <div className="sg-mac-mark" aria-hidden><SilvergrainMark size={260} /></div>
        </section>


      </main>

      <SiteFooter />
    </div>
  );
}
