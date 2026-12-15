"use client";

import { memo, useEffect, useId, useState } from "react";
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
      aria-pressed={saved} onClick={event => onToggle(event.detail === 0)}>
      <Star aria-hidden size={16} stroke={1.8} />
    </button>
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
          <linearGradient id={id + "varnish"}>
            <stop stopColor="#10031c" stopOpacity=".62" />
            <stop offset=".16" stopColor="#fff" stopOpacity="0" />
            <stop offset=".26" stopColor="#fff" stopOpacity=".36" />
            <stop offset=".39" stopColor="#fff" stopOpacity="0" />
            <stop offset=".69" stopColor="#261124" stopOpacity=".03" />
            <stop offset="1" stopColor="#100414" stopOpacity=".72" />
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
        <path d="M89 48Q103 49 115 43" stroke="#ffe1a3" strokeOpacity=".6" fill="none" />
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
        <ellipse cx="49" cy="18" rx="41" ry="10" fill="#30303a" stroke="#101019" strokeWidth="2" />
        <ellipse cx="49" cy="18" rx="32" ry="6" fill="#12111a" stroke="#62616a" strokeWidth="2" />
        <rect x="35" y="6" width="28" height="14" rx="4" fill={paint("metal")} />
        <ellipse cx="49" cy="6" rx="14" ry="4" fill="#090910" stroke="#555662" strokeWidth="2" />
        <path d="M40 6H58" stroke="#92939a" strokeWidth="2" />
      </svg>
    </span>
  );
});
