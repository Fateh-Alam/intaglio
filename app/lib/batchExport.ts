import { Zip, ZipPassThrough } from "fflate";
import { sha256Hex } from "./crypto";
import type { ContainerAppId } from "../types/document";

export interface BatchManifestItem {
  sourceName: string;
  sourceHash: string;
  renderer?: "metal" | "webgpu" | "webgl";
  profile?: "srgb" | "p3" | "pq";
  recipeHash: string;
  outputName: string | null;
  outputHash: string | null;
  dimensions: { width: number; height: number } | null;
  warnings: string[];
  failure: string | null;
}

export interface BatchManifest {
  formatVersion: "2.0.0";
  appId: ContainerAppId;
  createdAt: string;
  items: BatchManifestItem[];
}

export const safeFileStem = (name: string): string => name
  .replace(/\.[^.]+$/, "")
  .normalize("NFKD")
  .replace(/[^a-zA-Z0-9_-]+/g, "-")
  .replace(/^-+|-+$/g, "")
  .toLowerCase().slice(0, 180) || "untitled";

export function allocateBatchFilename(sourceName: string, extension: string, used: Set<string>): string {
  const stem = safeFileStem(sourceName);
  let index = 1;
  let candidate = `${stem}.${extension}`;
  while (used.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `${stem}-${index}.${extension}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export async function createBatchZip(outputs: ReadonlyMap<string, Blob>, manifest: BatchManifest, signal?: AbortSignal): Promise<Blob> {
  const entries = new Map(Array.from(outputs, ([name, blob]) => [`outputs/${name}`, blob]));
  entries.set("batch-manifest.json", new Blob([JSON.stringify(manifest, null, 2)]));
  return createFileZip(entries, signal);
}

/** Stream already-compressed image files without allocating another full RGBA buffer. */
export async function createFileZip(files: ReadonlyMap<string, Blob>, signal?: AbortSignal): Promise<Blob> {
  // fflate emits classic ZIP, whose file offsets and entry count have fixed limits.
  let budget = 22;
  for (const [name, blob] of files) budget += blob.size + 92 + 2 * new TextEncoder().encode(name).length;
  if (files.size >= 65535 || budget >= 2 ** 32 - 1)
    throw new Error("This ZIP would exceed 4 GB. Export fewer pictures at once or use a Mac folder.");
  const chunks: BlobPart[] = [];
  let resolveDone!: () => void;
  let rejectDone!: (error: Error) => void;
  const done = new Promise<void>((resolve, reject) => { resolveDone = resolve; rejectDone = reject; });
  const zip = new Zip((error, chunk, final) => {
    if (error) { rejectDone(error); return; }
    chunks.push(chunk.slice().buffer as ArrayBuffer);
    if (final) resolveDone();
  });
  try {
    for (const [name, blob] of files) {
      signal?.throwIfAborted();
      const entry = new ZipPassThrough(name);
      zip.add(entry);
      const reader = blob.stream().getReader();
      try {
        for (;;) {
          const { done: streamDone, value } = await reader.read();
          signal?.throwIfAborted();
          if (streamDone) { entry.push(new Uint8Array(0), true); break; }
          entry.push(value, false);
        }
      } finally {
        reader.releaseLock();
      }
    }
    zip.end();
    await done;
    return new Blob(chunks, { type: "application/zip" });
  } catch (error) {
    zip.terminate();
    throw error;
  }
}

export async function completedBatchItem(input: Omit<BatchManifestItem, "outputHash" | "failure"> & { output: Blob }): Promise<BatchManifestItem> {
  return { ...input, outputHash: await sha256Hex(input.output), failure: null };
}
