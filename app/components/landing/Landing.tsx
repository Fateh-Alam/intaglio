import Link from "next/link";
import { SilvergrainMark } from "../brand/SilvergrainMark";
import { ColophonFooterMark } from "../ColophonNote";
import { BRAND } from "../../lib/brand";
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
  ["16", "GPU render passes, shared by preview and export"],
  ["0", "photos uploaded, ever"],
];

const INDEX: ReadonlyArray<{ title: string; items: string[] }> = [
  { title: "Develop", items: ["Camera RAW, JPEG, PNG and WebP", "Exposure across ±5 stops", "Contrast, highlights, shadows, whites, blacks", "Protect highlights", "Temperature and tint", "Vibrance and saturation", "Clarity and dehaze", "Sharpening"] },
  { title: "Colour", items: ["Eight-band colour mixer in perceptual OKLCh", "Skin protection", "Three-way colour wheels with balance", "Master and RGB tone curves", "Film toe, shoulder and density", "Colour crossover", "Match colour to a reference photo", "Import .cube LUTs", "Bake your grade into a LUT"] },
  { title: "Local", items: ["Radial, linear and brush masks", "Luminance and colour-range masks", "Add, subtract and intersect parts", "Pressure-sensitive brush", "Coverage overlay", "Every develop slider inside a mask"] },
  { title: "Film and optics", items: [`${STOCKS.length} modeled film stocks`, "Grain that follows tone", "Halation and bloom", "Directional light with shine and rim", "Anamorphic streaks", "Colour fringing", "Vignette", "Lens distortion and keystone", "Crop, aspect and straighten"] },
  { title: "Creative", items: [`${EFFECTS.length} effects in ${new Set(EFFECTS.map((effect) => effect.group)).size} families`, "Stack, reorder and hide", "Confine any effect to a mask", "Your own palettes", "Animated phase", "Export animated effects as MP4"] },
  { title: "Words", items: ["Titles and captions with designed looks", "Watermarks", "Embed your own fonts"] },
  { title: "Inspect", items: ["Live histogram you can detach", "Grading scopes", "True one-to-one loupe", "Before and after, side by side", "Clipping warnings"] },
  { title: "Workflow", items: ["Node grade graph you can reorder", "Full history", "Snapshots, versions and virtual copies", "Command bar", "Lightroom-style shortcuts", "Portable look recipes", "Projects that embed their originals", "Proof sheets", "Batch and carousel export", "Edits recovered after a crash"] },
];

const PRINCIPLES: ReadonlyArray<[string, string]> = [
  ["No AI. Ever.", "Every pixel comes from classical image processing. Nothing is guessed or generated, so the same edit always gives the same photograph."],
  ["Nothing leaves.", "Your photographs are developed on your own device. They are never uploaded, and there is no account to make."],
  ["Every control is honest.", `If a slider is on screen, it changes pixels. All ${CONTROLS_TESTED} controls are swept through the real renderer by automated tests, and preview and export share one engine.`],
  ["Yours, offline.", "Install it once and it opens without a connection. Projects and recipes are plain files you keep."],
];

const SHORTCUTS: ReadonlyArray<[string, string]> = [
  ["\\", "Before / after"], ["R", "Crop & straighten"], ["Z", "Fit / 100%"], ["J", "Clipping"], ["M", "Masks"], ["⌘Z", "Undo"],
];

export function Landing() {
  return (
    <div className="sg-landing">
      <header className="sg-nav">
        <Link href="/" className="sg-nav-brand" aria-label={`${BRAND.name} home`}>
          <SilvergrainMark size={22} /><span className="brand-wordmark">{BRAND.name}</span>
        </Link>
        <nav aria-label="Sections">
          <a href="#library">Library</a>
          <a href="#everything">Everything</a>
          <a href="#principles">Principles</a>
          <Link href="/changelog">Journal</Link>
          <Link href="/editor" className="sg-nav-cta">Open the darkroom</Link>
        </nav>
      </header>

      <main>
        <LiveFilm />

        <section className="sg-numbers" aria-label="At a glance">
          {NUMBERS.map(([value, label]) => (
            <div key={label}><strong>{value}</strong><span>{label}</span></div>
          ))}
        </section>

        <section id="library" className="sg-section">
          <p className="sg-kicker"><span>II</span>The library</p>
          <h2 className="sg-title">Not screenshots.<br />Your graphics card, right now.</h2>
          <p className="sg-lede">Every tile below is the sample photograph developed by Silvergrain&rsquo;s engine on this device as it scrolls into view. What you see is exactly what an export would give you.</p>
          <LiveLibrary />
        </section>

        <section id="everything" className="sg-section">
          <p className="sg-kicker"><span>III</span>Everything</p>
          <h2 className="sg-title">The whole darkroom, listed.</h2>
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
          <p className="sg-kicker"><span>IV</span>Principles</p>
          <h2 className="sg-title">Light, held in silver.<br />Held by you.</h2>
          <div className="sg-principle-grid">
            {PRINCIPLES.map(([title, body], index) => (
              <article key={title}>
                <span className="sg-principle-number">0{index + 1}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="sg-section sg-mac" aria-labelledby="mac-title">
          <div className="sg-mac-copy">
            <p className="sg-kicker"><span>V</span>Silvergrain for Mac</p>
            <h2 id="mac-title" className="sg-title">Same pixels.<br />Native Metal.</h2>
            <p className="sg-lede">A native engine renders the same photograph on Apple silicon, tested against the web renderer frame by frame. It adds a Studio: paint motion into water and sky, blend a second exposure through a mask, and build film stocks of your own.</p>
            <ul className="sg-chips"><li>Native Metal engine</li><li>Motion Prints</li><li>Double Exposure</li><li>Film Stock builder</li><li>MP4 loops</li></ul>
            <p className="sg-mac-status">Not available yet. The web darkroom has everything else today.</p>
          </div>
          <div className="sg-mac-mark" aria-hidden><SilvergrainMark size={260} /></div>
        </section>

        <section className="sg-final">
          <SilvergrainMark size={64} />
          <h2 className="sg-title">Develop something.</h2>
          <p className="sg-lede">No install, no account, no upload. Drop a photograph in and it is yours to shape.</p>
          <div className="sg-final-cta">
            <Link className="sg-button sg-button-primary" href="/editor">Open the darkroom</Link>
            <Link className="sg-button" href="/editor?sample=1">Edit our sample</Link>
          </div>
        </section>
      </main>

      <footer className="sg-footer">
        <span className="sg-nav-brand"><SilvergrainMark size={18} /><span className="brand-wordmark">{BRAND.name}</span></span>
        <nav aria-label="Footer">
          <Link href="/editor">Darkroom</Link>
          <Link href="/presets">Recipes</Link>
          <Link href="/changelog">Journal</Link>
        </nav>
        <ColophonFooterMark />
      </footer>
    </div>
  );
}
