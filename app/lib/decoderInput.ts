// A project can store a JPEG in a much larger zero-filled allocation. Browser
// image decoders may buffer the whole backing file independently for the
// canvas, thumbnail and export. Only trim a verified run of NULs immediately
// after EOI. Keep all other trailers (including gain maps and motion photos).
// The original Blob stays in the project, draft and metadata readers.
const BLOCK = 4 * 1024 * 1024;

export async function decoderInput(original: Blob, signal?: AbortSignal): Promise<Blob> {
  if (original.size < BLOCK * 8 || original.type !== "image/jpeg") return original;
  const prefix = new Uint8Array(await original.slice(0, 2).arrayBuffer());
  if (prefix[0] !== 0xff || prefix[1] !== 0xd8) return original;
  for (let end = original.size; end > 0;) {
    signal?.throwIfAborted();
    const start = Math.max(0, end - BLOCK);
    const data = new Uint8Array(await original.slice(start, end).arrayBuffer());
    if (data.length !== end - start) throw new Error("The photograph changed while opening.");
    let i = data.length - 1;
    while (i >= 0 && data[i] === 0) i--;
    if (i >= 0) {
      const stop = start + i + 1;
      if (data[i] !== 0xd9 || original.size - stop < BLOCK) return original;
      const previous = i ? data[i-1] : new Uint8Array(await original.slice(start-1, start).arrayBuffer())[0];
      return previous === 0xff ? original.slice(0, stop, original.type) : original;
    }
    end = start;
  }
  return original;
}
