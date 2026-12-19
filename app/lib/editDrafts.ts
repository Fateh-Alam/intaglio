import { decoderInput } from "./decoderInput";
import type { IntaglioDocumentV2, RuntimeAssetStore, AssetReference } from "../types/document";
import type { TextOverlaySettings } from "../components/CinematicTextOverlay";
import type { WatermarkSettings } from "../types/editor";
import { createRuntimeAssetStore } from "./intaglioDocument";

export interface EditSnapshot {
  document: IntaglioDocumentV2;
  textOverlay: TextOverlaySettings;
  watermark: WatermarkSettings;
}
export interface DraftKey { id: string; revision: number }
export interface DraftSummary extends DraftKey { name: string; savedAt: number }
type StoredDraft = DraftSummary & EditSnapshot;
type MediaBytes = { bytes: ArrayBuffer; type: string };
let useMediaBytes = false;
let connection: Promise<IDBDatabase> | undefined;

function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("etch-edit-drafts", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("edits", { keyPath: "id" });
        request.result.createObjectStore("media");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
    }).catch((error) => { connection = undefined; throw error; });
  }
  return connection;
}

function completed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Local save was interrupted."));
    // A request error aborts the transaction. onabort carries the storage error.
  });
}

function mediaMap(runtime: RuntimeAssetStore, ref: AssetReference) {
  switch (ref.kind) {
    case "lut": return runtime.lutFiles;
    case "font": return runtime.fontFiles;
    case "comparison": return runtime.comparisonFiles;
    case "exposure": return runtime.exposureFiles;
    case "photo-tool": return runtime.photoFiles;
    default: return undefined;
  }
}

export async function saveDraft(key: DraftKey, snapshot: EditSnapshot, runtime: RuntimeAssetStore): Promise<DraftKey> {
  if (!useMediaBytes) {
    try { return await writeDraft(key, snapshot, runtime); }
    catch (error) {
      if (!(error instanceof DOMException) || !["UnknownError", "DataCloneError"].includes(error.name)) throw error;
      // Some WebKit data stores allow IndexedDB but reject Blob and File values.
      useMediaBytes = true;
    }
  }
  const db = await database();
  const read = db.transaction("edits");
  const request = read.objectStore("edits").get(key.id) as IDBRequest<StoredDraft | undefined>;
  await completed(read);
  const old = request.result;
  const current = (old?.revision ?? 0) === key.revision;
  const destination = current ? key : { id: crypto.randomUUID(), revision: 0 };
  const oldAssets = new Map((current ? old?.document.assets ?? [] : []).map(asset => [asset.id, asset.sha256]));
  const media = new Map<string, MediaBytes>();
  // A private WebKit store may refuse File/Blob values. The byte fallback
  // keeps every new buffer alive until commit, so bound their combined size
  // before reading anything. The previous complete revision remains usable.
  const changedBytes = snapshot.document.assets.reduce((sum, asset) =>
    sum + (oldAssets.get(asset.id) === asset.sha256 ? 0 : asset.byteLength), 0);
  if (changedBytes > 64 * 1024 * 1024) throw new Error("Use Save as Project for this edit in private browsing.");
  for (const asset of snapshot.document.assets) {
    if (oldAssets.get(asset.id) === asset.sha256) continue;
    const blob = asset.kind === "source" ? runtime.sourceFile : mediaMap(runtime, asset)?.get(asset.id);
    if (!blob) throw new Error("Missing recovery asset: " + asset.id);
    media.set(asset.id, { bytes: await blob.arrayBuffer(), type: blob.type });
  }
  try { return await writeDraft(destination, snapshot, runtime, media); }
  catch (error) {
    // A second tab changed this revision while the source bytes were loading.
    if (!(error instanceof StaleDraft)) throw error;
    return saveDraft({ id: crypto.randomUUID(), revision: 0 }, snapshot, runtime);
  }
}

class StaleDraft extends Error {}

async function writeDraft(key: DraftKey, snapshot: EditSnapshot, runtime: RuntimeAssetStore, buffers?: Map<string, MediaBytes>): Promise<DraftKey> {
  const db = await database();
  const tx = db.transaction(["edits", "media"], "readwrite");
  const done = completed(tx);
  const edits = tx.objectStore("edits");
  const media = tx.objectStore("media");
  const previous = edits.get(key.id) as IDBRequest<StoredDraft | undefined>;
  let next = key;
  let failure: Error | undefined;
  previous.onsuccess = () => {
    const old = previous.result;
    // Two tabs can resume one checkpoint. Preserve both edits if they diverge.
    const matches = (old?.revision ?? 0) === key.revision;
    next = matches ? { id: key.id, revision: key.revision + 1 } : { id: crypto.randomUUID(), revision: 1 };
    const oldAssets = new Map((matches ? old?.document.assets ?? [] : []).map(asset => [asset.id, asset.sha256]));
    try {
      if (buffers && !matches) throw new StaleDraft();
      for (const asset of snapshot.document.assets) {
        if (oldAssets.get(asset.id) !== asset.sha256) {
          const blob = asset.kind === "source" ? runtime.sourceFile : mediaMap(runtime, asset)?.get(asset.id);
          if (!blob) throw new Error("Missing recovery asset: " + (asset.originalName ?? asset.id));
          media.put(buffers ? buffers.get(asset.id)! : blob, [next.id, asset.id]);
        }
        oldAssets.delete(asset.id);
      }
      for (const id of oldAssets.keys()) media.delete([next.id, id]);
      edits.put({ ...snapshot, ...next, name: snapshot.document.source?.originalName ?? snapshot.document.title, savedAt: Date.now() });
    } catch (error) {
      failure = error instanceof Error ? error : new Error("Cannot save this edit.");
      tx.abort();
    }
  };
  try { await done; } catch (error) { throw failure ?? error; }
  return next;
}

export async function listDrafts(): Promise<DraftSummary[]> {
  const db = await database();
  const tx = db.transaction("edits");
  const rows = tx.objectStore("edits").getAll() as IDBRequest<StoredDraft[]>;
  await completed(tx);
  return rows.result.map(({ id, revision, name, savedAt }) => ({ id, revision, name, savedAt }))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export async function readDraft(id: string) {
  const db = await database();
  const tx = db.transaction(["edits", "media"]);
  const row = tx.objectStore("edits").get(id) as IDBRequest<StoredDraft | undefined>;
  const runtime = createRuntimeAssetStore();
  let missing = false;
  row.onsuccess = () => {
    for (const asset of row.result?.document.assets ?? []) {
      const get = tx.objectStore("media").get([id, asset.id]) as IDBRequest<Blob | MediaBytes | undefined>;
      get.onsuccess = () => {
        const value = get.result;
        const blob = value instanceof Blob || !value ? value : new Blob([value.bytes], { type: value.type });
        if (!blob) { missing = true; return; }
        if (asset.kind === "source") runtime.sourceFile = blob;
        else mediaMap(runtime, asset)?.set(asset.id, blob);
      };
    }
  };
  await completed(tx);
  if (!row.result || !runtime.sourceFile || missing) throw new Error("This local edit is incomplete.");
  runtime.sourceUrl = URL.createObjectURL(await decoderInput(runtime.sourceFile));
  return { draft: row.result, runtime };
}

export async function discardDraft(key: DraftKey) {
  const db = await database();
  const tx = db.transaction(["edits", "media"], "readwrite");
  const edits = tx.objectStore("edits");
  const row = edits.get(key.id) as IDBRequest<StoredDraft | undefined>;
  let changed = false;
  row.onsuccess = () => {
    if (!row.result) return;
    if (row.result.revision !== key.revision) { changed = true; return; }
    for (const asset of row.result.document.assets) tx.objectStore("media").delete([key.id, asset.id]);
    edits.delete(key.id);
  };
  await completed(tx);
  if (changed) throw new Error("This edit was updated in another window. Reopen the editor to see it.");
}
