import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { decoderInput } from "../../app/lib/decoderInput";

const block = 4 * 1024 * 1024;
const zero = new Blob([new Uint8Array(block)]);
const padded = (prefix: BlobPart, tail: BlobPart[] = [], type = "image/jpeg") =>
  new Blob([prefix, ...Array<Blob>(8).fill(zero), ...tail], { type });

describe("large image decoder input", () => {
  it("keeps all original bytes but excludes megabytes of empty padding from Firebird's decoder URL", async () => {
    const photo = new Uint8Array(await readFile("public/demo.jpg"));
    const blob = padded(photo);
    const readAll = vi.spyOn(blob, "arrayBuffer").mockRejectedValue(new Error("whole file read"));
    const input = await decoderInput(blob);
    expect(input.type).toBe(blob.type);
    expect(input.size).toBe(photo.length);
    expect(Buffer.compare(Buffer.from(await input.arrayBuffer()), photo)).toBe(0);
    expect(blob.size).toBe(photo.length + block * 8);
    expect(await blob.slice(-1).text()).toBe("\0");
    expect(readAll).not.toHaveBeenCalled();
  });

  it("checks the EOI marker even when its bytes straddle the read boundary", async () => {
    const header = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const original = new Blob([header, zero.slice(1), ...Array<Blob>(8).fill(zero)], { type: "image/jpeg" });
    expect((await decoderInput(original)).size).toBe(4);
  });

  it("leaves motion, gain map and other nonempty trailers untouched", async () => {
    const header = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    for (const item of [
      padded(header, ["motion"]),
      padded(header, [new Uint8Array([0x43, 0xd9]), zero]),
      padded(header, [], "image/png"),
      padded(new Uint8Array([0, 0, 0xff, 0xd9])),
      padded(new Uint8Array([0xff, 0xd8, 0x03, 0xd9])),
    ]) expect(await decoderInput(item)).toBe(item);
  });

  it("cancels pending reads before decoding", async () => {
    const stop = new AbortController();
    stop.abort();
    const file = padded(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    await expect(decoderInput(file, stop.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});
