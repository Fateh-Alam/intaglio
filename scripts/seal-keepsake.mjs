#!/usr/bin/env node
/**
 * Seals a keepsake for the first-light introduction.
 *
 *   node scripts/seal-keepsake.mjs
 *
 * Reads .keepsake/keepsake.json ({ "lines": [...], "closing": "..." }) and an
 * optional .keepsake/photo.jpg (or .png), plus the phrase from the
 * KEEPSAKE_PHRASE environment variable or .keepsake/phrase.txt. Writes only
 * the encrypted public/first-light/seal.bin. .keepsake/ is git-ignored.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { dirname, join } from "node:path";

const root = join(dirname(new URL(import.meta.url).pathname), "..");
const dir = join(root, ".keepsake");
const out = join(root, "public/first-light/seal.bin");
// Deliberately slow to guess; still well under a second to open on a phone.
const ITERATIONS = 2_000_000;

const normalize = (phrase) => phrase.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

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
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([header, body]));
writeFileSync(join(root, "prelaunch/public/opening/seal.bin"), Buffer.concat([header, body]));
console.log(`Sealed ${body.length} bytes to public/first-light/seal.bin${photoPath ? " (with photo)" : ""}.`);
