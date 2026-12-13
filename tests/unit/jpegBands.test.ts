import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it, vi } from "vitest";
import encode, { init as initEncoder } from "@jsquash/jpeg/encode.js";
import decode, { init as initDecoder } from "@jsquash/jpeg/decode.js";
import { JpegBands } from "../../app/editor/render/jpegBands";

vi.mock("@jsquash/jpeg/encode.js", { spy: true });

beforeAll(async () => {
  await initEncoder({ wasmBinary: await readFile("node_modules/@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm") });
  await initDecoder({ wasmBinary: await readFile("node_modules/@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm") });
});

// Alternate smooth gradients, hard edges, flat black, and fine noise to
// exercise changing optimized Huffman tables within the same photograph.
function pixels(width: number, height: number, offset = 0): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = offset; y < offset + height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * ((y - offset) * width + x);
      data[i] = y < 8 ? 0 : Math.sin(x * 0.13) * 122 + 127;
      data[i + 1] = y < 8 ? 0 : ((x * y) % 256);
      data[i + 2] = y < 8 ? 0 : (x > 13 ? (y * 17) % 255 : 20);
      data[i + 3] = 255;
    }
  }
  return { width, height, data } as ImageData;
}

function canvas(width: number, height: number, offset: number): HTMLCanvasElement {
  return {
    width, height, getContext: () => ({ getImageData: () => pixels(width, height, offset) }),
  } as unknown as HTMLCanvasElement;
}

async function bands(width: number, height: number, step: number, quality: number) {
  const encoder = new JpegBands(width, height, quality);
  for (let y = 0; y < height; y += step)
    await encoder.append(canvas(width, Math.min(step, height - y), y));
  return encoder.finish();
}

describe("bounded JPEG encoding", () => {
  for (const [width, height, step, quality] of [
    [173, 85, 8, 0.95], [131, 48, 16, 0.77], [8, 9, 8, 1], [1, 1, 8, 0.95],
  ]) {
    it(`retains each 4:4:4 strip and checks full-frame error across joins at ${width} × ${height}`, async () => {
      const blob = await bands(width, height, step, quality);
      expect(blob.type).toBe("image/jpeg");
      const result = await decode(await blob.arrayBuffer());
      expect([result.width, result.height]).toEqual([width, height]);
      const options = {
        quality: quality >= 0.9 ? 100 : Math.round(quality * 100),
        chroma_quality: 100,
        separate_chroma_quality: true,
        auto_subsample: false,
        chroma_subsample: 1,
        progressive: false,
        baseline: true,
        optimize_coding: false,
        arithmetic: false,
        trellis_opt_table: false,
      };
      // Rewriting Huffman codes must preserve every decoded sample. Compare
      // with independent strips to catch predictor or bit alignment errors.
      for (let y = 0; y < height; y += step) {
        const rows = Math.min(step, height - y);
        const strip = await decode(await encode(pixels(width, rows, y), options));
        expect(strip.data.every((v, i) => result.data[4 * width * y + i] === v)).toBe(true);
      }

      // MozJPEG optimizes across each input image. Measure RGB error against
      // a single encode both globally and on the rows bordering the joins.
      const full = await decode(await encode(pixels(width, height), options));
      let peak = 0, square = 0, seamSquare = 0, seamSamples = 0;
      for (let i = 0; i < full.data.length; i++) {
        if (i % 4 === 3) continue;
        const diff = Math.abs(result.data[i] - full.data[i]);
        const y = Math.floor(i / (4 * width));
        peak = Math.max(peak, diff);
        square += diff * diff;
        if ((y > 0 && y % step === 0) || (y + 1 < height && (y + 1) % step === 0)) {
          seamSquare += diff * diff;
          seamSamples++;
        }
      }
      const tolerance = quality >= 0.9 ? 0.25 : 3.5;
      expect(Math.sqrt(square / (width * height * 3))).toBeLessThan(tolerance);
      if (seamSamples) expect(Math.sqrt(seamSquare / seamSamples)).toBeLessThan(tolerance);
      if (quality >= 0.9) expect(peak).toBeLessThanOrEqual(1);
    });
  }

  it("declares the exact MCU interval and wraps restart markers every eight joins", async () => {
    const bytes = Buffer.from(await (await bands(173, 85, 8, 0.95)).arrayBuffer());
    const dri = bytes.indexOf(Buffer.from([255, 221, 0, 4]));
    expect(dri).toBeGreaterThan(0);
    expect(bytes.readUInt16BE(dri + 4)).toBe(22);
    const markers: number[] = [];
    for (let i = dri + 6; i < bytes.length; i++)
      if (bytes[i] === 255 && bytes[i + 1] >= 208 && bytes[i + 1] <= 215) markers.push(bytes[i + 1] - 208);
    expect(markers).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
  });

  it("rejects changes of quantizer, sampling, dimensions or an incomplete scan without consuming rows", async () => {
    const encoder = new JpegBands(17, 16, 0.95);
    await encoder.append(canvas(17, 8, 0));
    const strip = await encode(pixels(17, 8, 8), {
      baseline: true, progressive: false, auto_subsample: false, chroma_subsample: 1,
      quality: 100, separate_chroma_quality: true, chroma_quality: 100,
    });
    const bytes = Buffer.from(strip);
    const dqt = bytes.indexOf(Buffer.from([255, 219]));
    const sof = bytes.indexOf(Buffer.from([255, 192]));
    expect(dqt).toBeGreaterThan(0);
    expect(sof).toBeGreaterThan(dqt);
    for (const offset of [dqt + 5, sof + 11, sof + 8, bytes.length - 1]) {
      const broken = strip.slice(0);
      new Uint8Array(broken)[offset]++;
      vi.mocked(encode).mockResolvedValueOnce(broken);
      await expect(encoder.append(canvas(17, 8, 8))).rejects.toThrow(/incompatible/);
    }
    await encoder.append(canvas(17, 8, 8));
    expect((await decode(await encoder.finish().arrayBuffer())).height).toBe(16);
  });

  it("rejects missing rows, misalignment, changing heights, overflow and concurrent writes", async () => {
    const encoder = new JpegBands(19, 33, 0.95);
    expect(() => encoder.finish()).toThrow(/missing/);
    await expect(encoder.append(canvas(19, 7, 0))).rejects.toThrow(/dimensions/);
    await expect(encoder.append(canvas(18, 8, 0))).rejects.toThrow(/dimensions/);
    const first = encoder.append(canvas(19, 16, 0));
    await expect(encoder.append(canvas(19, 16, 0))).rejects.toThrow(/Wait/);
    await first;
    expect(() => encoder.finish()).toThrow(/missing/);
    await expect(encoder.append(canvas(19, 8, 16))).rejects.toThrow(/dimensions/);
    await encoder.append(canvas(19, 16, 16));
    await encoder.append(canvas(19, 1, 32));
    await expect(encoder.append(canvas(19, 1, 33))).rejects.toThrow(/dimensions/);
    expect(encoder.finish().size).toBeGreaterThan(0);
    await expect(new JpegBands(16384, 300, 1).append(canvas(16384, 256, 0))).rejects.toThrow(/interval/);
  });
});
