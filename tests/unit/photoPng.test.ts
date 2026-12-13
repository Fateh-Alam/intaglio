import { crc32, deflateSync, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodePng16, encodePng16 } from "../../app/lib/photoPng";

function chunk(tag: string, data: Buffer) {
  const result = Buffer.alloc(12 + data.length);
  result.writeUInt32BE(data.length);
  result.write(tag, 4);
  data.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

// Generate independent fixtures with Node zlib and stress arbitrary IDAT splits.
function png(width: number, height: number, type: number, rows: number[], extra: Buffer[] = [], depth = 16) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([depth, type], 8);
  const compressed = deflateSync(Buffer.from(rows));
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    ...extra,
    chunk("IDAT", compressed.subarray(0, 1)),
    chunk("IDAT", compressed.subarray(1, -2)),
    chunk("IDAT", compressed.subarray(-2)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("16-bit photo PNG", () => {
  it("writes tagged sRGB, network-order channels and straight alpha without quantizing", async () => {
    const frame = { width: 2, height: 1, data: Uint16Array.of(0x1201, 0x1202, 0x1203, 0, 0x1300, 0, 0xffff, 1) };
    const file = encodePng16(frame);
    expect(file.type).toBe("image/png");
    const bytes = Buffer.from(await file.arrayBuffer());
    expect([...bytes.subarray(24, 26)]).toEqual([16, 6]);
    expect(bytes.subarray(37, 41).toString()).toBe("sRGB");
    const parts = [];
    for (let i = 8; i < bytes.length;) {
      const end = i + 8 + bytes.readUInt32BE(i);
      expect(bytes.readUInt32BE(end)).toBe(crc32(bytes.subarray(i + 4, end)));
      if (bytes.subarray(i + 4, i + 8).toString() === "IDAT") parts.push(bytes.subarray(i + 8, end));
      i = end + 4;
    }
    expect([...inflateSync(Buffer.concat(parts))]).toEqual([
      1, 18, 1, 18, 2, 18, 3, 0, 0, 1, 255, 238, 254, 237, 252, 0, 1,
    ]);
    expect(decodePng16(bytes)).toEqual(frame);
  });

  it("accepts RGB16 and preserves transparent-key values without premultiplication", () => {
    const rgb = [0x80, 1, 0x70, 2, 0xff, 3];
    const bytes = png(2, 1, 2, [0, ...rgb, ...rgb.slice(0, -1), 4], [
      chunk("cICP", Buffer.from([1, 13, 0, 1])), chunk("tRNS", Buffer.from(rgb)),
    ]);
    expect([...decodePng16(bytes)!.data]).toEqual([0x8001, 0x7002, 0xff03, 0, 0x8001, 0x7002, 0xff04, 65535]);
  });

  it("reverses none, sub, up, average and Paeth filters including the left edge", () => {
    const rows = [
      0, 8, 6, 10, 12,
      1, 4, 2, 3, 9,
      2, 1, 1, 1, 1,
      3, 1, 1, 1, 1,
      4, 3, 4, 5, 6,
    ];
    const { data } = decodePng16(png(2, 5, 0, rows))!;
    expect([...data.filter((_, i) => i % 4 === 0)]).toEqual([
      0x0806, 0x0a0c, 0x0402, 0x070b, 0x0503, 0x080c, 0x0302, 0x0608, 0x0606, 0x0b0e,
    ]);
  });

  it("maps camera orientation while unpacking grayscale plus alpha", () => {
    const exif = Buffer.from("49492a0008000000010012010300010000000600000000000000", "hex");
    const image = decodePng16(png(1, 2, 4, [0, 0, 1, 0, 2, 0, 0, 3, 0, 4], [chunk("eXIf", exif)]));
    expect(image).toEqual({ width: 2, height: 1, data: Uint16Array.of(3, 3, 3, 4, 1, 1, 1, 2) });
  });

  it("streams across long rows, multiple compressed blocks and a non-zero byte offset", async () => {
    const width = 8501, height = 8;
    let seed = 33;
    const data = Uint16Array.from({ length: width * height * 4 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed >>> 16;
    });
    const file = encodePng16({ width, height, data });
    const buf = Buffer.concat([Buffer.from("pad"), Buffer.from(await file.arrayBuffer())]);
    const result = decodePng16(buf.subarray(3));
    expect(result!.data.every((v, i) => v === data[i])).toBe(true);
  });

  it.each([
    ["cICP", [9, 16, 0, 1]], ["cICP", [12, 13, 0, 1]], ["gAMA", [0, 1, 134, 160]],
    ["iCCP", [65, 0, 0]], ["cHRM", new Array(32).fill(0)],
  ] as const)("refuses unsupported %s instead of relabelling samples as sRGB", (tag, payload) => {
    expect(() => decodePng16(png(1, 1, 0, [0, 0, 1], [chunk(tag, Buffer.from(payload))]))).toThrow(/sRGB/);
  });

  it("delegates ordinary inputs to the existing reader", () => {
    expect(decodePng16(Uint8Array.of(255, 216))).toBeNull();
    expect(decodePng16(png(1, 1, 0, [0, 7], [], 8))).toBeNull();
  });

  it("rejects oversize headers, bad CRCs, invalid filters and truncated or excess image data", () => {
    const bad = png(1, 1, 0, [0, 0, 1]);
    bad[29] ^= 1;
    expect(() => decodePng16(bad)).toThrow(/damaged/);
    expect(() => decodePng16(png(10_000, 10_000, 6, []))).toThrow(/48 MP/);
    expect(() => decodePng16(png(1, 1, 0, [5, 1, 0]))).toThrow(/filter/);
    expect(() => decodePng16(png(1, 2, 0, [0, 1, 2]))).toThrow(/damaged/);
    expect(() => decodePng16(png(1, 1, 0, [0, 0, 0, 1]))).toThrow(/damaged/);
    expect(() => encodePng16({ width: 1, height: 1, data: new Uint16Array(3) })).toThrow(/RGBA/);
  });
});
