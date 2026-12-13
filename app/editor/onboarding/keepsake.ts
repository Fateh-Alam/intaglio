/**
 * A sealed keepsake. The payload is AES-GCM encrypted with a key derived from
 * a phrase (PBKDF2-SHA-256, many iterations) and ships only as ciphertext.
 * Without the phrase the file is noise; this module holds no secret.
 *
 * Layout: "SGK1" | iterations (uint32 BE) | salt (16) | iv (12) | ciphertext.
 */

export interface Keepsake {
  lines: string[];
  closing?: string;
  dedication?: string[];
  /** A JPEG or PNG, base64 encoded. */
  photo?: string;
}

export const SEAL_URL = "/first-light/seal.bin?v=dark-slide";
const MAGIC = "SGK1";

/** Forgiving about case, accents, spacing and punctuation. */
export function normalizePhrase(phrase: string): string {
  return phrase.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

let sealed: Promise<ArrayBuffer | null> | null = null;

/** Fetches the sealed file once. Resolves null when none ships. */
export function loadSeal(): Promise<ArrayBuffer | null> {
  sealed ??= fetch(SEAL_URL, { cache: "force-cache" })
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .then((buffer) => (buffer && new TextDecoder().decode(buffer.slice(0, 4)) === MAGIC ? buffer : null))
    .catch(() => null);
  return sealed;
}

export async function openSeal(buffer: ArrayBuffer, phrase: string): Promise<Keepsake | null> {
  const normalized = normalizePhrase(phrase);
  if (normalized.length < 6 || !globalThis.crypto?.subtle || buffer.byteLength < 52) return null;
  const view = new DataView(buffer);
  const iterations = view.getUint32(4);
  const salt = new Uint8Array(buffer, 8, 16);
  const iv = new Uint8Array(buffer, 24, 12);
  const body = new Uint8Array(buffer, 36);
  try {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalized), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, body);
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as Keepsake;
    return Array.isArray(parsed.lines) ? parsed : null;
  } catch {
    return null;
  }
}

/** A phrase carried in the URL fragment (#k=…). Fragments never reach a server. */
export function phraseFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.hash.slice(1)).get("k");
}

export function clearPhraseFromLocation(): void {
  const url = new URL(window.location.href);
  const params = new URLSearchParams(url.hash.slice(1));
  if (!params.has("k")) return;
  params.delete("k");
  url.hash = params.toString();
  window.history.replaceState(window.history.state, "", url.href);
}

const PENDING = "silvergrain:first-light:pending";

/**
 * Holds a linked phrase for this tab only, so a reload (such as the offline
 * worker taking control on a first visit) cannot lose it after the URL is
 * cleaned. Never sent anywhere; gone when the tab closes or the keepsake opens.
 */
export function rememberPhrase(phrase: string): void {
  try { sessionStorage.setItem(PENDING, phrase); } catch { /* Storage can be disabled. */ }
}

export function pendingPhrase(): string | null {
  try { return sessionStorage.getItem(PENDING); } catch { return null; }
}

export function forgetPhrase(): void {
  try { sessionStorage.removeItem(PENDING); } catch { /* Storage can be disabled. */ }
}
