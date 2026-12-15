"use client";

import { memo, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { IconStar, IconStarFilled } from "@tabler/icons-react";
import { FILM_EMULATIONS, FILM_EMULATION_INDEX, type FilmEmulation } from "../../lib/filmEmulations";
import { PRESETS } from "../../lib/presets";
import { readPreference } from "../../ui/storage";
import "./FilmVault.css";

// Several recipes have the same name as a stock. Only store catalogue IDs,
// never a copy of a photograph, its settings or the rendered thumbnails.
const storageKey = "silvergrain:film-vault:1";
const catalogue = new Set([
  ...FILM_EMULATIONS.filter(film => film.id !== "none").map(film => "film:" + film.id),
  ...PRESETS.map(recipe => "recipe:" + recipe.id),
]);

function readVault() {
  const entries = readPreference<string[]>(storageKey, [], (value): value is string[] =>
    Array.isArray(value) && value.every(id => typeof id === "string"));
  return new Set(entries.filter(id => catalogue.has(id)));
}

export function useFilmVault() {
  const [saved, setSaved] = useState(readVault);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setSaved(readVault());
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function toggle(id: string) {
    const next = new Set(saved);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSaved(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...next]));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }
  return { saved, temporary, toggle };
}

export function VaultStar({ name, saved, onToggle }: { name: string; saved: boolean; onToggle: (keyboard: boolean) => void }) {
  const label = saved ? "Remove " + name + " from Film Vault" : "Add " + name + " to Film Vault";
  const Star = saved ? IconStarFilled : IconStar;
  return (
    <button className="sg-vault-star ui-focus" type="button" title={label} aria-label={label}
      aria-pressed={saved} onClick={event => {
        const button = event.currentTarget;
        if (!saved && button.closest("[data-personality]") && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
          // Only the enamel insert turns. The button and its hit area stay still.
          button.firstElementChild?.animate?.([
            { transform: "rotate(-16deg) scale(.8)" },
            { transform: "rotate(294deg) scale(1.32)", offset: .48 },
            { transform: "rotate(374deg) scale(.96)", offset: .82 },
            { transform: "rotate(360deg)" },
          ], { duration: 480, easing: "ease-out" });
        }
        onToggle(event.detail === 0);
      }}>
      <span aria-hidden="true"><Star size={16} stroke={1.8} /></span>
    </button>
  );
}

// Each recipe gets its own slide mount and printer's mark. The aperture
// contains the existing, live-edited thumbnail, including its fallback.
const mounts: Record<string, [paper: string, ink: string, spot: string, mark: string]> = {
  "intaglio-poster": ["#ff5e44", "#271724", "#fff3d6", "M0 16 8 0h6L6 16zm10 0 8-16h6l-8 16zm10 0 8-16h6l-8 16z"],
  "kodak-portra-400": ["#ffe1a7", "#641e39", "#d94755", "M0 16a16 16 0 0 1 32 0h-4a12 12 0 0 0-24 0zm7 0a9 9 0 0 1 18 0h-4a5 5 0 0 0-10 0z"],
  "cinematic-teal-orange": ["#104757", "#f5e7cd", "#ff8649", "M0 1h32v4H0zm0 10h32v4H0zm9-5h14v4H9z"],
  "fuji-superia-400": ["#b3e0be", "#123f32", "#9f427e", "M0 10 9 1l7 7 7-7 9 9v6l-9-9-7 7-7-7-9 9z"],
  "bleach-bypass": ["#d7dcdc", "#212832", "#6e7781", "M0 0h32L0 6zm0 8h32v2H0zm0 8 32-5v5z"],
  "ilford-hp5": ["#222327", "#fff5df", "#ffca47", "M0 1h7v14H0zm10 0h5v14h-5zm8 0h3v14h-3zm6 0h2v14h-2zm5 0h1v14h-1z"],
  "cinestill-800t": ["#262047", "#efdefb", "#ff7453", "M16 0q1 7 16 8-15 1-16 8Q15 9 0 8 15 7 16 0Z"],
};

export function RecipeMount({ recipeId, children }: { recipeId: string; children: ReactNode }) {
  const mount = useRef<HTMLSpanElement>(null);
  const [paper, ink, spot, mark] = mounts[recipeId] ?? mounts["intaglio-poster"];
  const number = String(PRESETS.findIndex(recipe => recipe.id === recipeId) + 1).padStart(2, "0");

  useEffect(() => {
    const element = mount.current;
    const proof = element?.querySelector("canvas");
    if (!element || !proof) return;
    // Sample five narrow bands from the finished proof. Never decode the
    // original here or keep a second copy of the photograph.
    const chips = document.createElement("canvas");
    chips.width = 5;
    chips.height = 1;
    const ctx = chips.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    const update = () => {
      element.style.removeProperty("--proof-strip");
      if (!proof.dataset.ready) return;
      ctx.clearRect(0, 0, 5, 1);
      ctx.drawImage(proof, 0, 0, 5, 1);
      let pixels: Uint8ClampedArray;
      try {
        pixels = ctx.getImageData(0, 0, 5, 1).data;
      } catch {
        // A browser can block canvas readback. Leave the printed hatch in place.
        return;
      }
      const bands = Array.from({ length: 5 }, (_, i) => {
        const [r, g, b] = pixels.subarray(i * 4, i * 4 + 3);
        return `rgb(${r} ${g} ${b}) ${i * 20}% ${(i + 1) * 20}%`;
      });
      element.style.setProperty("--proof-strip", `linear-gradient(90deg,${bands.join(",")})`);
    };
    const observer = new MutationObserver(update);
    observer.observe(proof, { attributes: true, attributeFilter: ["data-ready"] });
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <span ref={mount} className="sg-recipe-mount" aria-hidden="true" data-recipe-id={recipeId}
      style={{ "--mount-paper": paper, "--mount-ink": ink, "--mount-spot": spot } as CSSProperties}>
      {children}
      <span className="sg-recipe-imprint">
        <svg viewBox="0 0 34 16" focusable="false"><path d={mark} fill="currentColor" /></svg>
        <span className="sg-recipe-strip" />
        <span>SG {number}</span>
      </span>
    </span>
  );
}

// Original wrappers, keyed to the rendering IDs. Stocks carry their actual
// speed suffix. The stylised looks use a wordmark instead of a fictitious ISO.
const wrappers: Record<string, [mark: string, paper: string, stripe: string, ink?: string]> = {
  kodak_portra_400: ["400", "#ffca6f", "#a32c48"],
  fujifilm_velvia_50: ["50", "#c4efae", "#197854"],
  kodak_tri_x_400: ["400", "#272a31", "#ffc834", "#fff6dd"],
  cinestill_800t: ["800T", "#20304c", "#ff624a", "#ffdfac"],
  ilford_hp5: ["400", "#ecece3", "#269375"],
  fujifilm_pro_400h: ["400H", "#a1d4bc", "#69417e"],
  kodak_ektar_100: ["100", "#bd262e", "#ffb734", "#fff6d9"],
  wes_anderson: ["WES", "#ffb3a3", "#8f263f"],
  teal_and_orange: ["T+O", "#135969", "#ff8038", "#ffeac6"],
  cyberpunk: ["CYBR", "#552095", "#fd3e9b", "#8afaff"],
  matrix: ["ZION", "#14392b", "#69e984", "#b4ffc8"],
  bleach_bypass: ["BLCH", "#d6d5bf", "#54636c"],
  vintage_70s: ["70s", "#eac477", "#b54a23"],
  polaroid_fade: ["INST", "#f4dec7", "#cc6382"],
  noir: ["NOIR", "#22222a", "#e5dcca", "#ffffff"],
  agfa_apx_100: ["100", "#c6c9ce", "#ad2437"],
  kodachrome_64: ["64", "#ef4439", "#ffce43", "#fff9d9"],
  fuji_superia_400: ["400", "#217657", "#f77369", "#fffbe4"],
  ilford_pan_f_50: ["50", "#eeeeea", "#3157ad"],
  kodak_gold_200: ["200", "#ffc326", "#cf3622"],
  lomography_cn_800: ["800", "#d32765", "#f6dc45", "#fff8cd"],
  fomapan_400: ["400", "#b4c4d7", "#d43239"],
  cinestill_50d: ["50D", "#ffdfae", "#1289a2"],
  kodak_vision3_500t: ["500T", "#262337", "#e97d27", "#ffe7a8"],
  fuji_provia_100f: ["100F", "#174a75", "#61c2a4", "#effffa"],
  intaglio_amber_plate: ["AMBR", "#784225", "#efb147", "#ffedbc"],
  intaglio_prussian_ink: ["INK", "#142952", "#809fdc", "#f5eddf"],
  intaglio_celadon: ["JADE", "#afd99a", "#307266"],
  intaglio_carta: ["CARTA", "#efdfbc", "#8f5729"],
  intaglio_verdigris: ["VERD", "#1c605b", "#d59252", "#d5ffec"],
  intaglio_obsidian: ["OBS", "#191920", "#8f879e", "#f3efeb"],
};

export const FilmCartridge = memo(function FilmCartridge({ film }: { film: FilmEmulation }) {
  const id = useId();
  const [mark, paper, stripe, ink = "#161924"] = wrappers[film.id] ?? ["SG", "#eae3cf", "#dc3544"];
  const number = String(FILM_EMULATION_INDEX[film.id]).padStart(2, "0");
  const finish = film.type === "bw" ? "B&W" : film.type === "duotone" ? "DUO" : film.tone.toUpperCase();
  const paint = (name: string) => "url(#" + id + name + ")";
  return (
    <span className="sg-vault-roll" aria-hidden="true" data-film-id={film.id} data-finish={film.type}>
      <svg viewBox="0 0 122 136" focusable="false">
        <defs>
          <linearGradient id={id + "metal"}>
            <stop stopColor="#060711" /><stop offset=".12" stopColor="#292937" />
            <stop offset=".25" stopColor="#656575" /><stop offset=".31" stopColor="#31313b" />
            <stop offset=".63" stopColor="#13131b" /><stop offset=".9" stopColor="#05050a" />
            <stop offset="1" stopColor="#40414a" />
          </linearGradient>
          <linearGradient id={id + "lip"} x2="0" y2="1">
            <stop stopColor="#bbb9c9" /><stop offset=".22" stopColor="#4b4d5a" />
            <stop offset=".75" stopColor="#161721" /><stop offset="1" stopColor="#05050b" />
          </linearGradient>
          <linearGradient id={id + "varnish"}>
            <stop stopColor="#10031c" stopOpacity=".62" />
            <stop offset=".12" stopColor="#542f3e" stopOpacity=".09" />
            <stop offset=".21" stopColor="#fff4d2" stopOpacity=".18" />
            <stop offset=".26" stopColor="#fff" stopOpacity=".49" />
            <stop offset=".31" stopColor="#fff" stopOpacity=".26" />
            <stop offset=".43" stopColor="#fff" stopOpacity="0" />
            <stop offset=".69" stopColor="#261124" stopOpacity=".03" />
            <stop offset=".89" stopColor="#180720" stopOpacity=".6" />
            <stop offset=".94" stopColor="#fffbe3" stopOpacity=".12" />
            <stop offset="1" stopColor="#100414" stopOpacity=".8" />
          </linearGradient>
          <linearGradient id={id + "leader"}>
            <stop stopColor="#261415" /><stop offset=".68" stopColor="#a25d39" />
            <stop offset="1" stopColor="#4a2926" />
          </linearGradient>
        </defs>
        {/* Perforations are punched through the curved film leader. */}
        <path fill={paint("leader")} fillRule="evenodd" stroke="#2d1715" strokeWidth="1.2"
          d="M76 29Q96 35 116 27V67Q101 70 103 84V101Q90 106 76 100Z
          M88 36h6v7h-6zM99 35h6v7h-6zM109 33h5v7h-5zM88 92h6v7h-6zM97 91h4v7h-4z" />
        <path d="M89 48Q103 49 115 43V64Q100 69 101 86L89 87Z" fill="#291520" opacity=".64" />
        <path d="M89 48Q103 49 115 43M89 88L101 87" stroke="#ffe1a3" strokeOpacity=".65" fill="none" />
        <path d="M98 33Q94 58 98 102" stroke="#ffbf83" strokeOpacity=".2" strokeWidth="4" fill="none" />
        <rect x="10" y="22" width="78" height="103" rx="7" fill={paint("metal")} />
        <ellipse cx="49" cy="123" rx="40" ry="9" fill={paint("metal")} stroke="#11121a" strokeWidth="2" />
        <path d="M12 122Q48 136 86 122" fill="none" stroke="#ada9b4" strokeOpacity=".58" strokeWidth="2" />
        <path d="M11 24Q49 37 87 24V118Q50 132 11 118Z" fill={paper} />
        <path d="M11 28Q48 42 87 28V48Q46 60 11 48Z" fill={stripe} />
        <path d="M11 54Q50 66 87 54M11 95Q50 107 87 95" stroke={stripe} fill="none" strokeWidth="4" />
        <g textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="900">
          <text x="49" y="48" fill="#111" opacity=".45" fontSize="12" dy="1">SG {number}</text>
          <text x="49" y="48" fill="white" fontSize="12">SG {number}</text>
          <text x="49" y="90" fill={ink} fontSize="32" textLength="64" lengthAdjust="spacingAndGlyphs">{mark}</text>
          <text x="49" y="117" fill={ink} fontSize="11" letterSpacing="1">{finish}</text>
        </g>
        <path d="M11 24Q49 37 87 24V118Q50 132 11 118Z" fill={paint("varnish")} />
        <rect x="84" y="26" width="6" height="92" rx="2" fill={paint("metal")} />
        <rect x="8" y="17" width="82" height="13" rx="6" fill={paint("metal")} />
        <path d="M12 29Q48 42 86 29" fill="none" stroke="#160f21" opacity=".34" strokeWidth="4" />
        <ellipse cx="49" cy="18" rx="41" ry="10" fill={paint("lip")} stroke="#101019" strokeWidth="2" />
        <path d="M11 20Q23 30 59 27M12 123Q27 129 46 129" fill="none" stroke="#e7e2ed" opacity=".77" strokeWidth="1.5" />
        <ellipse cx="49" cy="18" rx="32" ry="6" fill="#12111a" stroke="#62616a" strokeWidth="2" />
        <rect x="35" y="6" width="28" height="14" rx="4" fill={paint("metal")} />
        <ellipse cx="49" cy="6" rx="14" ry="4" fill="#090910" stroke="#555662" strokeWidth="2" />
        <path d="M37 5Q48 1 59 5" fill="none" stroke="#e4e3eb" strokeWidth="1.8" />
        <path d="M42 5H56V8H42Z" fill="#525461" />
        <path d="M14 17Q21 12 35 12M64 12Q75 13 82 17" fill="none" stroke="#ffffff" opacity=".62" strokeWidth="1.2" />
      </svg>
    </span>
  );
});
