import { sha256Hex } from "./crypto";
import { sourceHash } from "./intaglioDocument";
import { initial, tools, type Depth, type Options, type Point, type Stroke, type Tool } from "./photoTools";
import type { AssetReference, IntaglioDocumentV2, RuntimeAssetStore } from "../types/document";

// Session state belongs to a single original. The grade, undo stack and
// portable look never carry files, brush positions or per-photo guides.
export type PhotoEdit = {
  options: Options;
  anchor: Point | null;
  heal: boolean;
  opacity: number;
  files: File[];
  map?: Depth;
  maskId?: string;
};
export type PhotoSessions = { last: Tool; edits: Partial<Record<Tool, PhotoEdit>> };
export const emptySessions: PhotoSessions = { last: "heal", edits: {} };
export const defaultEdit: PhotoEdit = { options: initial, anchor: null, heal: true, opacity: 1, files: [] };

type StoredEdit = {
  settings: Omit<Options, "texture"> & { detailGain: number };
  anchor: Point | null;
  heal: boolean;
  opacity: number;
  frames: { id: string; name: string }[];
  depth?: { id: string; width: number; height: number };
  maskId?: string;
};
export type SavedPhotoTools = {
  version: 1;
  original: string;
  last: Tool;
  edits: Partial<Record<Tool, StoredEdit>>;
};
const fileHashes = new WeakMap<Blob, Promise<string>>();
const planes = new WeakMap<Depth, Blob>();
const planeType = "application/x-silvergrain-gray8";
const mimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const validTool = (value: string): value is Tool => Object.hasOwn(tools, value);
function requireEdit(ok: unknown): asserts ok {
  if (!ok) throw Error("Photo tools data is incomplete or does not match this original. Reopen an intact project.");
}
function range(n: number, min: number, max: number) {
  requireEdit(Number.isFinite(n) && n >= min && n <= max);
}
function point(p: Point) {
  range(p.x, 0, 1);
  range(p.y, 0, 1);
}
function brush(stroke: Stroke) {
  requireEdit(typeof stroke.heal === "boolean" && Array.isArray(stroke.points) && stroke.points.length);
  point(stroke.source);
  range(stroke.radius, 0.002, 0.12);
  range(stroke.opacity, 0, 1);
  stroke.points.forEach(point);
}

function checkSettings(key: Tool, edit: StoredEdit) {
  const s = edit.settings;
  requireEdit(Array.isArray(s.strokes) && Array.isArray(s.points) && s.points.length <= 4);
  requireEdit(s.strokes.length <= 4096 && (key === "heal" || !s.strokes.length));
  requireEdit((key === "perspective" || !s.points.length) && (key === "negative" || !s.base));
  s.points.forEach(point);
  let count = 0;
  for (const stroke of s.strokes) {
    count += stroke.points.length;
    requireEdit(count <= 250000);
    brush(stroke);
  }
  if (edit.anchor !== null) point(edit.anchor);
  if (s.base !== null) point(s.base);
  for (const flag of [edit.heal, s.align, s.deghost, s.mono]) requireEdit(typeof flag === "boolean");
  range(edit.opacity, 0, 1);
  range(s.radius, key === "heal" ? 0.002 : 0.001, key === "heal" ? 0.12 : 0.06);
  range(s.detailGain, 0, 2);
  range(s.colour, 0, 2);
  range(s.light, -1, 1);
  range(s.focus, 0, 1);
  range(s.aperture, 1, 16);
  range(s.bloom, 0, 1);
  range(s.gamma, 0.3, 3);
  range(s.spacing, 0.3, 4);
  requireEdit([0, 5, 6, 8].includes(s.blades));
}

// Enforce source identity and a closed set of links. Reject orphaned photos,
// wrong media roles and invalid brush geometry before changing the open edit.
export function validatePhotoTools(doc: IntaglioDocumentV2) {
  const refs = doc.assets.filter(a => a.kind === "photo-tool");
  const data = doc.photoTools;
  if (data === undefined) return requireEdit(!refs.length);
  requireEdit(data.version === 1 && doc.source && data.original === doc.source.sha256);
  requireEdit(validTool(data.last) && data.edits && typeof data.edits === "object" && !Array.isArray(data.edits));
  const used = new Set<string>();
  const assets = new Map(refs.map(a => [a.id, a]));
  for (const [key, entry] of Object.entries(data.edits)) {
    requireEdit(validTool(key) && entry);
    checkSettings(key, entry);
    requireEdit(Array.isArray(entry.frames) && entry.frames.length <= 8);
    requireEdit(key === "merge" || key === "stack" || !entry.frames.length);
    for (const link of entry.frames) {
      const asset = assets.get(link.id);
      requireEdit(asset && mimeTypes.has(asset.mimeType) && typeof link.name === "string" &&
        link.name.length <= 255 && !/[\\/\0]/.test(link.name));
      used.add(link.id);
    }
    if (entry.maskId !== undefined) requireEdit(key === "blur" && typeof entry.maskId === "string" && !entry.depth);
    if (entry.depth) {
      const { id, width, height } = entry.depth;
      const asset = assets.get(id);
      requireEdit(key === "blur" && asset?.mimeType === planeType && Number.isInteger(width) &&
        Number.isInteger(height) && width > 0 && height > 0 && width <= 1536 && height <= 1536 &&
        asset.byteLength === width * height);
      used.add(id);
    }
  }
  requireEdit(used.size === refs.length);
}

function digest(blob: Blob) {
  let hash = fileHashes.get(blob);
  if (!hash) {
    hash = sha256Hex(blob).catch(error => { fileHashes.delete(blob); throw error; });
    fileHashes.set(blob, hash);
  }
  return hash;
}

export async function capturePhotoTools(doc: IntaglioDocumentV2, sessions: PhotoSessions) {
  const media = new Map<string, Blob>();
  if (!Object.keys(sessions.edits).length) return media;
  requireEdit(doc.source);
  const saved: SavedPhotoTools = { version: 1, original: doc.source.sha256, last: sessions.last, edits: {} };
  const assets: AssetReference[] = [];
  const register = async (blob: Blob, mimeType: string) => {
    const sha256 = await digest(blob);
    const suffix = mimeType === planeType ? "gray8" : "frame";
    const id = suffix + "-" + sha256;
    if (!media.has(id)) {
      assets.push({ id, kind: "photo-tool", sha256, mimeType, byteLength: blob.size,
        path: "assets/photo-tools/" + sha256 + "." + suffix });
      media.set(id, blob);
    }
    return id;
  };
  for (const [tool, edit] of Object.entries(sessions.edits)) {
    requireEdit(validTool(tool));
    const { texture, ...options } = edit.options;
    const entry: StoredEdit = {
      settings: { ...options, detailGain: texture }, frames: [],
      anchor: edit.anchor, heal: edit.heal, opacity: edit.opacity,
    };
    for (const file of edit.files) {
      const type = file.type || (/\.png$/i.test(file.name) ? "image/png" : /\.webp$/i.test(file.name) ? "image/webp" : "image/jpeg");
      entry.frames.push({ id: await register(file, type), name: file.name.replace(/[\\/\0]/g, "_").slice(0, 255) });
    }
    if (edit.map) {
      let blob = planes.get(edit.map);
      if (!blob) {
        blob = new Blob([edit.map.data.slice()], { type: planeType });
        planes.set(edit.map, blob);
      }
      entry.depth = { id: await register(blob, planeType), width: edit.map.width, height: edit.map.height };
    } else if (edit.maskId) entry.maskId = edit.maskId;
    saved.edits[tool] = entry;
  }
  doc.photoTools = saved;
  doc.assets.push(...assets);
  validatePhotoTools(doc);
  return media;
}

export async function restorePhotoTools(doc: IntaglioDocumentV2, runtime: RuntimeAssetStore): Promise<PhotoSessions> {
  validatePhotoTools(doc);
  const saved = doc.photoTools;
  if (!saved) return emptySessions;
  requireEdit(runtime.sourceFile && await sourceHash(runtime.sourceFile) === saved.original);
  const edits: PhotoSessions["edits"] = {};
  const media = new Map<string, Blob>();
  for (const asset of doc.assets) {
    if (asset.kind !== "photo-tool") continue;
    const file = runtime.photoFiles?.get(asset.id);
    requireEdit(file && file.size === asset.byteLength && await digest(file) === asset.sha256);
    media.set(asset.id, file);
  }
  for (const [key, entry] of Object.entries(saved.edits)) {
    requireEdit(validTool(key));
    const { detailGain, ...settings } = entry.settings;
    const files = entry.frames.map(({ id, name }) => {
      const blob = media.get(id)!;
      const file = new File([blob], name, { type: blob.type, lastModified: 0 });
      fileHashes.set(file, digest(blob));
      return file;
    });
    const edit: PhotoEdit = { options: { ...settings, texture: detailGain }, files,
      anchor: entry.anchor, heal: entry.heal, opacity: entry.opacity };
    if (entry.maskId) edit.maskId = entry.maskId;
    if (entry.depth) {
      const { width, height, id } = entry.depth;
      const plane = media.get(id)!;
      edit.map = { width, height, data: new Uint8Array(await plane.arrayBuffer()) };
      planes.set(edit.map, plane);
    }
    edits[key] = edit;
  }
  return { last: saved.last, edits };
}
