import { Inflate, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { MAX_CONTAINER_BYTES, MAX_CONTAINER_ENTRIES } from "../types/document";

export class IntaglioContainerError extends Error {
  constructor(public readonly code: string, message: string) { super(message); this.name = "IntaglioContainerError"; }
}

export const safePath = (path: string): boolean => !path.startsWith("/") && !/[\\\0\r\n]/.test(path)
  && path.split("/").every(part => part !== ".." && part !== "." && part !== "");

// Only the directory and two text files ever need contiguous memory. In particular,
// a valid 1 GB archive does not imply a valid 1 GB JSON document.
const MAX_DIRECTORY_BYTES = 16 * 1024 * 1024;
export const MAX_MANIFEST_BYTES = 64 * 1024 * 1024;
export const MAX_CHECKSUM_BYTES = 16 * 1024 * 1024;

interface ZipEntry {
  path: string;
  offset: number;
  end: number;
  method: number;
  flags: number;
  compressedSize: number;
  size: number;
}

function invalidZip(message = "This is not a valid packaged Silvergrain file."): never {
  throw new IntaglioContainerError("invalid-zip", message);
}

async function range(file: Blob, start: number, length: number): Promise<Uint8Array> {
  if (start < 0 || start + length > file.size) invalidZip();
  const bytes = new Uint8Array(await file.slice(start, start + length).arrayBuffer());
  if (bytes.length !== length) invalidZip("The project was truncated while opening.");
  return bytes;
}

export async function readZipDirectory(file: Blob): Promise<Map<string, ZipEntry>> {
  if (file.size > MAX_CONTAINER_BYTES) throw new IntaglioContainerError("too-large", "This project exceeds Silvergrain's 1 GB limit.");
  // The ZIP end record can be followed by a comment up to 65,535 bytes long.
  const start = Math.max(0, file.size - 65_557);
  const tail = await range(file, start, file.size - start);
  const trailer = new DataView(tail.buffer);
  let end = tail.length - 22;
  while (end >= 0 && (trailer.getUint32(end, true) !== 0x06054b50 ||
    end + 22 + trailer.getUint16(end + 20, true) !== tail.length)) end--;
  if (end < 0) invalidZip();
  const count = trailer.getUint16(end + 10, true);
  const length = trailer.getUint32(end + 12, true);
  const central = trailer.getUint32(end + 16, true);
  if (count === 0xffff || length === 0xffffffff || central === 0xffffffff)
    throw new IntaglioContainerError("zip64", "ZIP64 containers are outside the Silvergrain format.");
  if (trailer.getUint32(end + 4, true) !== 0 || trailer.getUint16(end + 8, true) !== count)
    invalidZip("Multi-part ZIP files are unsupported.");
  if (count > MAX_CONTAINER_ENTRIES || length > MAX_DIRECTORY_BYTES || central + length !== start + end)
    throw new IntaglioContainerError("entry-limit", "The container has too many or invalid entries.");

  const bytes = await range(file, central, length);
  const view = new DataView(bytes.buffer);
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder();
  let position = 0, expanded = 0, compressed = 0;
  for (let index = 0; index < count; index++) {
    if (position + 46 > length || view.getUint32(position, true) !== 0x02014b50) invalidZip();
    const flags = view.getUint16(position + 8, true);
    const method = view.getUint16(position + 10, true);
    const compressedSize = view.getUint32(position + 20, true);
    const size = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const offset = view.getUint32(position + 42, true);
    const next = position + 46 + nameLength + view.getUint16(position + 30, true) + view.getUint16(position + 32, true);
    if (next > length || offset + 30 + compressedSize > central) invalidZip();
    const path = decoder.decode(bytes.subarray(position + 46, position + 46 + nameLength));
    if (!safePath(path)) throw new IntaglioContainerError("unsafe-path", `The container contains an unsafe path: ${path}.`);
    if (entries.has(path)) throw new IntaglioContainerError("duplicate-entry", `The container contains duplicate entry ${path}.`);
    if (flags & 1) throw new IntaglioContainerError("encrypted-entry", "Encrypted ZIP entries are unsupported.");
    if (method !== 0 && method !== 8) invalidZip("This ZIP compression method is unsupported.");
    if (method === 0 && size !== compressedSize) invalidZip();
    if ((path === "manifest.json" && size > MAX_MANIFEST_BYTES) || (path === "checksums.sha256" && size > MAX_CHECKSUM_BYTES))
      throw new IntaglioContainerError("metadata-size", "The project's manifest or checksum list is too large.");
    compressed += compressedSize;
    expanded += size;
    entries.set(path, { path, offset, end: central, method, flags, compressedSize, size });
    position = next;
  }
  if (position !== length) invalidZip();
  if (expanded > MAX_CONTAINER_BYTES) throw new IntaglioContainerError("expanded-size", "The expanded project exceeds Silvergrain's 1 GB limit.");
  if (expanded > compressed * 200) throw new IntaglioContainerError("compression-ratio", "The container has an unsafe compression ratio.");
  // Directory order need not match physical order. No entry may consume the
  // next local header, even when a streaming writer used data descriptors.
  const ordered = [...entries.values()].sort((a, b) => a.offset - b.offset);
  for (let i = 1; i < ordered.length; i++) ordered[i - 1].end = ordered[i].offset;
  return entries;
}

export async function readZipEntry(file: Blob, entry: ZipEntry, mime = ""): Promise<Blob> {
  const { offset, compressedSize, size, method, flags, path } = entry;
  const header = new DataView((await range(file, offset, 30)).buffer);
  const nameLength = header.getUint16(26, true);
  const data = offset + 30 + nameLength + header.getUint16(28, true);
  if (data + compressedSize > entry.end || header.getUint32(0, true) !== 0x04034b50 ||
      header.getUint16(6, true) !== flags || header.getUint16(8, true) !== method ||
      (!(flags & 8) && (header.getUint32(18, true) !== compressedSize || header.getUint32(22, true) !== size)) ||
      new TextDecoder().decode(await range(file, offset + 30, nameLength)) !== path)
    invalidZip("The ZIP local entry disagrees with its directory.");

  // Current projects store the original photograph and photo-tool frames
  // verbatim. Their slices can stay backed by the same file through editing.
  if (method === 0) return file.slice(data, data + size, mime);

  // Repacked legacy archives may deflate even the photograph. Never allocate
  // from the declared size. Feed small input blocks to cap each inflate step,
  // retaining the output as immutable Blob parts instead of one JS buffer.
  const parts: Blob[] = [];
  const pending: ArrayBuffer[] = [];
  let written = 0, buffered = 0;
  const inflater = new Inflate(chunk => {
    written += chunk.length;
    if (written > size) invalidZip("An entry expands beyond its declared length.");
    if (chunk.length) pending.push(chunk.slice().buffer);
    buffered += chunk.length;
    // Avoid a separate browser Blob handle for each tiny DEFLATE block.
    if (buffered >= 1024 * 1024) {
      parts.push(new Blob(pending));
      pending.length = 0;
      buffered = 0;
    }
  });
  for (let cursor = 0; cursor < compressedSize;) {
    const block = await range(file, data + cursor, Math.min(512 * 1024, compressedSize - cursor));
    cursor += block.length;
    try {
      for (let i = 0; i < block.length; i += 4096) {
        inflater.push(block.subarray(i, i + 4096), cursor === compressedSize && i + 4096 >= block.length);
      }
    } catch {
      invalidZip("A compressed entry is damaged or exceeds its declared length.");
    }
  }
  if (!compressedSize || written !== size) invalidZip("A compressed entry has the wrong length.");
  if (buffered) parts.push(new Blob(pending));
  return new Blob(parts, { type: mime });
}

export type StreamEntry = { path: string; source: Blob | Uint8Array; compress: boolean };
const opfsCleanup = new WeakMap<Blob, () => Promise<void>>();

export async function releaseContainerOutput(blob: Blob): Promise<void> {
  const cleanup = opfsCleanup.get(blob);
  if (!cleanup) return;
  opfsCleanup.delete(blob);
  await cleanup();
}

export async function createStreamingZip(entries: readonly StreamEntry[], mimeType: string, preferOpfs: boolean): Promise<Blob> {
  const chunks: Blob[] = [];
  let directory: FileSystemDirectoryHandle | undefined;
  let handle: FileSystemFileHandle | undefined;
  let writer: FileSystemWritableFileStream | undefined;
  const name = `intaglio-${crypto.randomUUID()}.tmp`;
  async function cleanup() {
    try { await directory?.removeEntry(name); } catch { /* May already have been removed. */ }
  }

  // Both ZipPassThrough and ZipDeflate are synchronous. Drain every push
  // before asking for more input, including the final directory. A slow disk
  // must not leave an archive's worth of pending writes on the JS heap.
  const pending: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  let complete = false;
  let passthrough: { input: Uint8Array; slice: Blob } | undefined;
  const archive = new Zip((error, chunk, final) => {
    if (error) throw error;
    bytes += chunk.byteLength;
    if (bytes > MAX_CONTAINER_BYTES) throw new IntaglioContainerError("too-large", "The packaged file exceeds Silvergrain's 1 GB limit.");
    if (writer) pending.push(chunk.slice());
    else if (passthrough && chunk === passthrough.input) chunks.push(passthrough.slice);
    else if (chunk.length) chunks.push(new Blob([chunk.slice().buffer]));
    complete = final;
  });
  async function drain() {
    if (writer) for (const chunk of pending) await writer.write(chunk);
    pending.length = 0;
  }

  try {
    if (preferOpfs) {
      try {
        directory = await navigator.storage.getDirectory();
        handle = await directory.getFileHandle(name, { create: true });
        writer = await handle.createWritable();
      } catch {
        throw new IntaglioContainerError("storage-unavailable", "Silvergrain could not create a temporary project file. Free local storage or leave Private Browsing and try again.");
      }
    }
    for (const { source, path, compress } of entries) {
      const stream = compress ? new ZipDeflate(path, { level: 6 }) : new ZipPassThrough(path);
      archive.add(stream);
      const size = source instanceof Blob ? source.size : source.length;
      const block = 1024 * 1024;
      for (let start = 0; start < size; start += block) {
        if (source instanceof Blob) {
          const slice = source.slice(start, start + block);
          const input = new Uint8Array(await slice.arrayBuffer());
          if (input.length !== Math.min(block, size - start)) throw new IntaglioContainerError("asset", "A source file changed while saving.");
          // ZipPassThrough returns its input unmodified. Reuse that range of
          // the original file instead of retaining a second copy in memory.
          if (!writer && !compress) passthrough = { input, slice };
          stream.push(input, false);
          passthrough = undefined;
        } else stream.push(source.subarray(start, start + block), false);
        await drain();
      }
      stream.push(new Uint8Array(0), true);
      await drain();
    }
    archive.end();
    await drain();
    if (!complete) throw new IntaglioContainerError("incomplete", "The project could not be finished.");
    if (writer && handle) {
      await writer.close();
      const file = await handle.getFile();
      if (file.size !== bytes) throw new IntaglioContainerError("incomplete", "The temporary project file is incomplete.");
      opfsCleanup.set(file, cleanup);
      return file;
    }
    return new Blob(chunks, { type: mimeType });
  } catch (error) {
    archive.terminate();
    try { await writer?.abort(); } catch { /* Already closed or errored. */ }
    await cleanup();
    throw error;
  }
}
