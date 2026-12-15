import { DEFAULT_LAYERS, isEmptyTitleSlot, type TitleDocument, type TitleLayer, type LayerOverrides } from "./titleModel";

type Position = "mast" | "lower" | "middle" | "side" | "tilt" | "foot";
interface Poster {
  name: string;
  genre: string;
  title: string;
  position: Position;
  ink: string;
  accent: string;
  size: number;
  style: LayerOverrides;
}
const cream = "#fff0d2",
  orange = "#ff5828",
  white = "#fffaf2",
  black = "#17151b";
const race: LayerOverrides = { font: "firebird", textCase: "upper", tracking: 0.055, leading: 1.07, slant: -9 };
const wide: LayerOverrides = { font: "sans", weight: 250, textCase: "upper", tracking: 0.42, leading: 1.38 };
const bold: LayerOverrides = { font: "sans", weight: 900, textCase: "upper", tracking: -0.065, leading: 0.87 };
const romantic: LayerOverrides = { font: "book", weight: 500, italic: true, tracking: -0.065, leading: 0.93 };
const classic: LayerOverrides = { font: "display", weight: 650, textCase: "upper", tracking: 0.055, leading: 1 };
const tall: LayerOverrides = { font: "condensed", tracking: 0.02, textCase: "upper", leading: 0.83 };

export const posters: Poster[] = [
  {
    name: "Redline",
    genre: "Action",
    title: "RED\nLINE",
    position: "tilt",
    ink: orange,
    accent: cream,
    size: 0.195,
    style: { ...race, finish: "firebird", secondary: "#9c260f", edge: cream },
  },
  {
    name: "Last orbit",
    genre: "Sci-fi",
    title: "VESPER",
    position: "middle",
    ink: white,
    accent: "#a9cbfe",
    size: 0.102,
    style: { ...wide, glow: 0.7, glowColor: "#8dcaff" },
  },
  {
    name: "Sunday",
    genre: "Romance",
    title: "After Sunday",
    position: "mast",
    ink: "#fff7d2",
    accent: white,
    size: 0.165,
    style: { ...romantic, shadow: 0.54 },
  },
  {
    name: "No return",
    genre: "Thriller",
    title: "NO RETURN",
    position: "side",
    ink: "#ffd836",
    accent: cream,
    size: 0.238,
    style: tall,
  },
  {
    name: "Blackout",
    genre: "Horror",
    title: "HOLLOW",
    position: "lower",
    ink: "#ff252e",
    accent: "#ffddd2",
    size: 0.17,
    style: { ...classic, weight: 900, tracking: -0.075, glow: 0.56, glowColor: "#8f0205" },
  },
  {
    name: "Small hours",
    genre: "Independent",
    title: "small hours",
    position: "foot",
    ink: "#e5fca5",
    accent: white,
    size: 0.122,
    style: { ...bold, textCase: "lower" },
  },
  {
    name: "Neon rain",
    genre: "Neo-noir",
    title: "Midnight",
    position: "tilt",
    ink: "#ff88bc",
    accent: "#ffe4d7",
    size: 0.19,
    style: { ...romantic, glow: 0.8, glowColor: "#ff007b", finish: "gradient", secondary: "#bd86ff" },
  },
  {
    name: "The passage",
    genre: "Period",
    title: "The Passage",
    position: "mast",
    ink: black,
    accent: "#f8c48c",
    size: 0.103,
    style: { ...classic, weight: 400, tracking: 0.011, shadow: 0 },
  },
  {
    name: "Super eight",
    genre: "Comedy",
    title: "OFF SCRIPT",
    position: "lower",
    ink: "#ffcb45",
    accent: white,
    size: 0.134,
    style: { ...bold, bend: 0.32, finish: "lift", secondary: "#e34224", edge: "#401a19" },
  },
  {
    name: "Signal",
    genre: "Cyberpunk",
    title: "SIGNAL_01",
    position: "middle",
    ink: "#9dffc6",
    accent: "#9dffc6",
    size: 0.112,
    style: {
      font: "mono",
      weight: 700,
      tracking: -0.04,
      finish: "echo",
      secondary: "#2725fe",
      edge: "#fa2664",
      depth: 0.044,
    },
  },
  {
    name: "Witness",
    genre: "Documentary",
    title: "WITNESS",
    position: "foot",
    ink: white,
    accent: orange,
    size: 0.164,
    style: bold,
  },
  {
    name: "Electric",
    genre: "Concert",
    title: "SOUNDCHECK",
    position: "mast",
    ink: "#eeff53",
    accent: white,
    size: 0.205,
    style: { ...tall, finish: "hollow", outline: 0.013 },
  },
  {
    name: "Heatwave",
    genre: "Road movie",
    title: "HEATWAVE",
    position: "tilt",
    ink: "#ffdb93",
    accent: "#ffe6c5",
    size: 0.165,
    style: { ...race, finish: "gradient", secondary: orange, bend: 0.28 },
  },
  {
    name: "North",
    genre: "Western",
    title: "NORTH",
    position: "lower",
    ink: "#e9b069",
    accent: cream,
    size: 0.164,
    style: { ...classic, weight: 900, finish: "lift", depth: 0.047, edge: black, secondary: "#642918" },
  },
  {
    name: "Letters",
    genre: "Drama",
    title: "Yours, still",
    position: "middle",
    ink: white,
    accent: cream,
    size: 0.19,
    style: { font: "serif", italic: true, tracking: 0.008, shadow: 0.66 },
  },
  {
    name: "Extra time",
    genre: "Sport",
    title: "OVERTIME",
    position: "side",
    ink: orange,
    accent: white,
    size: 0.167,
    style: { ...bold, slant: -12 },
  },
];

const plan: Record<Position, [number, number, number, number, number]> = {
  // title x, title y, rotation, tagline y, cast y
  mast: [0.5, 0.19, 0, 0.318, 0.071],
  lower: [0.5, 0.69, 0, 0.799, 0.089],
  middle: [0.5, 0.48, 0, 0.61, 0.083],
  side: [0.136, 0.46, -90, 0.77, 0.085],
  tilt: [0.5, 0.482, -8, 0.78, 0.086],
  foot: [0.5, 0.715, 0, 0.6, 0.079],
};
export const roles = [
  ["dateline", "Cast", "YOUR CAST     •     YOUR CAST"],
  ["title", "Title", ""],
  ["director-tagline", "Tagline", "Every road leads somewhere."],
  [
    "credits",
    "Billing",
    "a film by YOUR NAME  starring YOUR CAST\nphotography by YOUR NAME  edited by YOUR NAME  music by YOUR NAME",
  ],
  ["director-date", "Release", "COMING SOON"],
] as const;

export function direct(doc: TitleDocument, p: Poster, aspect: number): TitleDocument {
  const [x, y, rotation, tagline, cast] = plan[p.position];
  const result: TitleLayer[] = [];
  for (const [id, label, initial] of roles) {
    const source = doc.layers.find((l) => l.id === id);
    if (source?.locked) {
      result.push(source);
      continue;
    }
    const base = DEFAULT_LAYERS.find((l) => l.id === id);
    const useExample =
      !source ||
      isEmptyTitleSlot(source) ||
      (source.text === base?.text && !source.label) ||
      (id === "title" && source.text === source.exampleTitle);
    const text = useExample ? initial || p.title : source.text;
    const layer: TitleLayer = {
      id,
      label,
      text,
      enabled: true,
      kind: base?.kind ?? "text",
      x: 0.5,
      y: cast,
      align: "center",
      look: "arrival",
      size: 0.023,
      fit: true,
      maxWidth: 0.83,
      opacity: 1,
      overrides: {
        font: "sans",
        weight: 650,
        tracking: 0.21,
        color: p.accent,
        shadow: 0.66,
        glow: 0,
        textCase: "upper",
      },
    };
    if (id === "title") {
      Object.assign(layer, {
        x,
        y,
        rotation,
        exampleTitle: useExample ? p.title : undefined,
        size: p.size,
        maxWidth: p.position === "side" ? Math.min(1, 0.65 / aspect) : 0.865,
        overrides: { tracking: 0, shadow: 0.38, glow: 0, ...p.style, color: p.ink },
      });
    } else if (id === "director-tagline") {
      Object.assign(layer, {
        y: tagline,
        size: 0.033,
        overrides: { font: "book", weight: 400, italic: true, tracking: 0.016, shadow: 0.85, color: white },
      });
    } else if (id === "credits") {
      Object.assign(layer, {
        y: 0.866,
        size: 0.031,
        maxWidth: 0.75,
        overrides: {
          font: "condensed",
          weight: 400,
          tracking: 0.035,
          leading: 0.91,
          accent: p.accent,
          color: white,
          shadow: 0.42,
        },
      });
    } else if (id === "director-date") {
      Object.assign(layer, { y: 0.935, size: 0.025 });
    }
    result.push(layer);
  }
  // Preserve captions, independent lettering and any stickers. The previous
  // poster's assigned roles are replaced, never a second copy on top.
  return {
    ...doc,
    matte: { ratio: 0, color: "#000000", opacity: 1 },
    scrim: 0.86,
    layers: [...result, ...doc.layers.filter((l) => !result.some((r) => r.id === l.id))],
  };
}
