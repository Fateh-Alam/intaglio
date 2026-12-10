import { BRAND } from "./brand";

export const COLOPHON_EVENT = "etch:colophon";

export const COLOPHON = {
  heading: BRAND.name,
  description: BRAND.shortDescription,
  typography: "Silvergrain Edgeprint, Schibsted Grotesk and IBM Plex Mono",
} as const;

export function isColophonQuery(raw: string): boolean {
  const query = raw.trim().toLowerCase();
  return query === "colophon" || query === `about ${BRAND.name.toLowerCase()}`;
}

export function openColophon(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(COLOPHON_EVENT));
}
