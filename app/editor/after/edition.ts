export type { Cover as Design } from "../../lib/editions";

export const papers = [
  { name: "Persimmon", paper: "#ff5b36", ink: "#211a24", accent: "#ffe39a" },
  { name: "Iris", paper: "#aaa2f4", ink: "#241f32", accent: "#ff5029" },
  { name: "Night", paper: "#25212b", ink: "#f1eadb", accent: "#deff73" },
  { name: "Oat", paper: "#f6efdd", ink: "#282328", accent: "#ed4827" },
  { name: "Clover", paper: "#c9e6bf", ink: "#0f312e", accent: "#13634d" },
];
export const covers = ["Iris", "Cutout", "Bloom"];
export type Stock = typeof papers[number];
export type PrintFace = "Condensed" | "Grotesk" | "Serif" | "Mono";

export function editionTitle(title: string) {
  return Array.from(title.trim().replace(/\s+/g, " ")).slice(0, 24).join("") || "Untitled";
}

// A public edition uses Firebird in place of the artist’s photograph. Keep
// the same serial on both sleeves without hashing or transmitting any pixels.
export function editionMarks(title: string, look: string) {
  const label = editionTitle(title);
  const treatment = (look.trim() || "Original").toUpperCase();
  let hash = 97;
  for (const char of label + treatment) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;
  const serial = (hash % 999 + 1).toString().padStart(3, "0");
  const code = hash.toString(16).toUpperCase().padStart(8, "0");
  return { label, treatment, hash, serial, code };
}

export function editionFilename(title: string) {
  return editionTitle(title).replace(/[\\/:*?"<>|\p{Cc}\p{Cf}\p{Cs}]/gu, "-").replace(/^\.+|\.+$/g, "") || "Silvergrain";
}

// Read the generated name of the local variable font once. The other faces use
// stable family names shared with the editor's pinned lettering families.
let brand: string | undefined;
export function printFace(font: PrintFace, size: number) {
  if (font === "Grotesk") {
    brand ||= getComputedStyle(document.documentElement).getPropertyValue("--font-brand-sans").trim() || "sans-serif";
    return `800 ${size}px ${brand}, sans-serif`;
  }
  if (font === "Serif") return `italic 400 ${size}px "Instrument Serif", serif`;
  if (font === "Condensed") return `400 ${size}px "Bebas Neue", sans-serif`;
  return `500 ${size}px "IBM Plex Mono", monospace`;
}

export async function preparePrint(images: HTMLImageElement[], title: string) {
  const families: PrintFace[] = ["Grotesk", "Condensed", "Serif", "Mono"];
  await Promise.all([
    ...families.map(family =>
      document.fonts.load(printFace(family, 48), "Silvergrain Nº 0123456789 " + title).catch(() => [])),
    ...images.map(async image => {
      if (!image.complete) await image.decode();
      if (!image.naturalWidth) throw new Error("The photograph could not be loaded.");
    }),
  ]);
}
