#!/usr/bin/env node
/**
 * Seals a keepsake for the first-light introduction.
 *
 *   node scripts/seal-keepsake.mjs
 *   node scripts/seal-keepsake.mjs --from-sealed /path/to/seal.bin
 *
 * Reads .keepsake/keepsake.json ({ "lines": [...], "closing": "..." }) and an
 * optional .keepsake/photo.jpg (or .png), plus the phrase from the
 * KEEPSAKE_PHRASE environment variable or .keepsake/phrase.txt. An already
 * sealed roll can be supplied directly for release. Both output files are ignored by Git.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { dirname, join } from "node:path";

const root = join(import.meta.dirname, "..");
const dir = join(root, ".keepsake");
const destinations = ["public/first-light/seal.bin", "prelaunch/public/opening/seal.bin"];
// Deliberately slow to guess; still well under a second to open on a phone.
const ITERATIONS = 2_000_000;

const normalize = (phrase) => phrase.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

async function sealPrivateSource() {
  const phrase = normalize(process.env.KEEPSAKE_PHRASE ?? (existsSync(join(dir, "phrase.txt")) ? readFileSync(join(dir, "phrase.txt"), "utf8") : ""));
  if (phrase.length < 6) throw new Error("Choose a phrase of at least 6 characters that only the recipient would know.");
  if (phrase.length < 10 || /^[\d ]+$/.test(phrase)) console.warn("Warning: short or numeric phrases can be guessed offline by someone who finds the sealed file. Adding a word makes it far stronger.");
  const message = JSON.parse(readFileSync(join(dir, "keepsake.json"), "utf8"));
  if (!Array.isArray(message.lines) || message.lines.length === 0) throw new Error("keepsake.json needs a non-empty \"lines\" array.");
  const photoPath = ["photo.jpg", "photo.jpeg", "photo.png"].map((name) => join(dir, name)).find(existsSync);
  if (photoPath) message.photo = readFileSync(photoPath).toString("base64");

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(phrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(message))));

  const header = new Uint8Array(36);
  header.set(new TextEncoder().encode("SGK1"), 0);
  new DataView(header.buffer).setUint32(4, ITERATIONS);
  header.set(salt, 8);
  header.set(iv, 24);
  return Buffer.concat([header, body]);
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--from-sealed")) {
  throw new Error("Usage: node scripts/seal-keepsake.mjs [--from-sealed /path/to/seal.bin]");
}
const roll = args.length ? readFileSync(args[1]) : await sealPrivateSource();
if (roll.length < 53 || roll.toString("ascii", 0, 4) !== "SGK1" || roll.readUInt32BE(4) === 0) {
  throw new Error("Expected an SGK1 encrypted keepsake.");
}
for (const relative of destinations) {
  const file = join(root, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, roll);
}
console.log("Prepared the sealed keepsake for both Silvergrain sites.");
