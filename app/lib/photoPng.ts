import { Unzlib, Zlib } from "fflate";

type Frame16 = { width: number; height: number; data: Uint16Array };
const signature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const srgbChroma = [31270, 32900, 64000, 33000, 30000, 60000, 15000, 6000];
const badProfile = "Photo tools need an sRGB PNG. Convert the 16-bit photo to sRGB without an embedded ICC profile first.";

function check(ok: boolean, message = "This 16-bit PNG is damaged or incomplete."): asserts ok {
  if (!ok) throw Error(message);
}

function checkSize(width: number, height: number) {
  check(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0);
  check(width * height <= 48_000_000 && Math.max(width, height) <= 65535,
    "Photo tools support PNGs up to 48 MP and 65,535 pixels per side.");
}

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let j = 0; j < 8; j++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});
function crc(bytes: Uint8Array, start: number, end: number) {
  let value = 0xffffffff;
  for (let i = start; i < end; i++) value = table[(value ^ bytes[i]) & 255] ^ (value >>> 8);
  return ~value >>> 0;
}

function exifOrientation(exif: DataView) {
  check(exif.byteLength >= 8);
  const little = exif.getUint16(0) === 0x4949;
  check((little || exif.getUint16(0) === 0x4d4d) && exif.getUint16(2, little) === 42);
  const offset = exif.getUint32(4, little);
  check(offset + 2 <= exif.byteLength);
  const end = offset + 2 + exif.getUint16(offset, little) * 12;
  check(end <= exif.byteLength);
  for (let i = offset + 2; i < end; i += 12) {
    if (exif.getUint16(i, little) !== 0x112) continue;
    check(exif.getUint16(i + 2, little) === 3 && exif.getUint32(i + 4, little) === 1);
    const orientation = exif.getUint16(i + 8, little);
    check(orientation >= 1 && orientation <= 8);
    return orientation;
  }
  return 1;
}

function paeth(a: number, b: number, c: number) {
  const da = Math.abs(b - c), db = Math.abs(a - c), dc = Math.abs(a + b - 2 * c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
}

// Undo PNG prediction on bytes, before reading any big-endian samples. The
// zero prefix on both rows supplies the imaginary pixel left of column zero.
function unfilter(row: Uint8Array, prev: Uint8Array, stride: number) {
  const filter = row[stride - 1];
  row[stride - 1] = 0;
  switch (filter) {
    case 0: break;
    case 1:
      for (let i = stride; i < row.length; i++) row[i] += row[i - stride];
      break;
    case 2:
      for (let i = stride; i < row.length; i++) row[i] += prev[i];
      break;
    case 3:
      for (let i = stride; i < row.length; i++) row[i] += (row[i - stride] + prev[i]) >>> 1;
      break;
    case 4:
      for (let i = stride; i < row.length; i++) row[i] += paeth(row[i - stride], prev[i], prev[i - stride]);
      break;
    default: throw Error("The 16-bit PNG has an invalid scanline filter.");
  }
}

// Hold the zlib trailer across arbitrary IDAT boundaries. Feeding small blocks
// also bounds inflation before a malformed stream can exceed its declared size.
function inflateRows(bytes: Uint8Array, view: DataView, start: number, end: number, accept: (b: Uint8Array) => void) {
  let a = 1, b = 0;
  const stream = new Unzlib((block) => {
    // fflate validates the header but leaves the Adler-32 check to the caller.
    for (let i = 0; i < block.length;) {
      const stop = Math.min(i + 5552, block.length);
      for (; i < stop; i++) b += a += block[i];
      a %= 65521;
      b %= 65521;
    }
    accept(block);
  });
  const size = 16384, pending = new Uint8Array(size + 8);
  let count = 0;
  for (let pos = start; pos < end;) {
    const length = view.getUint32(pos);
    const next = pos + 8 + length;
    for (let i = pos + 8; i < next;) {
      const n = Math.min(pending.length - count, next - i);
      pending.set(bytes.subarray(i, i + n), count);
      i += n;
      count += n;
      if (count === pending.length) {
        stream.push(pending.subarray(0, size));
        pending.copyWithin(0, size);
        count = 8;
      }
    }
    pos = next + 4;
  }
  check(count >= 8);
  stream.push(pending.subarray(0, count), true);
  check(new DataView(pending.buffer).getUint32(count - 4) === b * 65536 + a);
}

/** Return null for ordinary browser-decodable inputs. Never silently reduce a
 * 16-bit source to canvas precision or label a wide-gamut source as sRGB. */
export function decodePng16(bytes: Uint8Array): Frame16 | null {
  if (!signature.every((v, i) => bytes[i] === v)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  check(bytes.length >= 33 && view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452);
  if (bytes[24] !== 16) return null;
  const w = view.getUint32(16), h = view.getUint32(20), type = bytes[25];
  checkSize(w, h);
  check([0, 2, 4, 6].includes(type) && !bytes[26] && !bytes[27]);
  check(!bytes[28], "Save the 16-bit PNG without interlacing to use Photo tools.");
  const color = !!(type & 2), alpha = !!(type & 4);
  const stride = (color ? 6 : 2) + (alpha ? 2 : 0);
  let start = 0, end = 0, complete = false, orientation = 1;
  let transparent: number[] | undefined;
  for (let pos = 8; pos + 12 <= bytes.length;) {
    const length = view.getUint32(pos), p = pos + 8, next = p + length + 4;
    check(next <= bytes.length && crc(bytes, pos + 4, p + length) === view.getUint32(p + length));
    const tag = String.fromCharCode(...bytes.subarray(pos + 4, p));
    switch (tag) {
      case "IHDR": check(pos === 8); break;
      case "cICP": check(!start && length === 4 && view.getUint32(p) === 0x010d0001, badProfile); break;
      case "sRGB": check(!start && length === 1 && bytes[p] <= 3, badProfile); break;
      case "gAMA": check(!start && length === 4 && Math.abs(view.getUint32(p) - 45455) <= 1, badProfile); break;
      case "cHRM":
        check(!start && length === 32 && srgbChroma.every((v, i) =>
          Math.abs(view.getUint32(p + i * 4) - v) <= 1), badProfile);
        break;
      case "iCCP": throw Error(badProfile);
      case "acTL": throw Error("Use a still 16-bit PNG for Photo tools.");
      case "eXIf": orientation = exifOrientation(new DataView(bytes.buffer, bytes.byteOffset + p, length)); break;
      case "PLTE": check(!start && color && length > 0 && length <= 768 && length % 3 === 0); break;
      case "tRNS":
        check(!start && !alpha && !transparent && length === stride);
        transparent = Array.from({ length: 3 }, (_, c) => view.getUint16(color ? p + 2 * c : p));
        break;
      case "IDAT":
        check(!start || end === pos);
        if (!start) start = pos;
        end = next;
        break;
      case "IEND":
        check(!!start && length === 0 && next === bytes.length);
        complete = true;
        break;
      default: check(!!(bytes[pos + 4] & 32), "This PNG uses an unsupported critical chunk.");
    }
    pos = next;
  }
  check(complete);

  // Store directly in display orientation without a second frame buffer.
  const first = [0, 0, w - 1, w * h - 1, w * (h - 1), 0, h - 1, w * h - 1, h * (w - 1)][orientation];
  const dx = [0, 1, -1, -1, 1, h, h, -h, -h][orientation];
  const dy = [0, w, w, -w, -w, 1, -1, -1, 1][orientation];
  const data = new Uint16Array(w * h * 4);
  let row = new Uint8Array((w + 1) * stride), prev = new Uint8Array(row.length);
  let filled = stride - 1, y = 0;
  inflateRows(bytes, view, start, end, (block) => {
    for (let i = 0; i < block.length;) {
      check(y < h);
      const n = Math.min(row.length - filled, block.length - i);
      row.set(block.subarray(i, i + n), filled);
      i += n;
      filled += n;
      if (filled < row.length) continue;
      unfilter(row, prev, stride);
      const samples = new DataView(row.buffer);
      for (let p = stride, k = (first + dy * y) * 4; p < row.length; p += stride, k += dx * 4) {
        const r = samples.getUint16(p), g = color ? samples.getUint16(p + 2) : r;
        const b = color ? samples.getUint16(p + 4) : r;
        data[k] = r;
        data[k + 1] = g;
        data[k + 2] = b;
        data[k + 3] = alpha ? samples.getUint16(p + stride - 2)
          : transparent && r === transparent[0] && g === transparent[1] && b === transparent[2] ? 0 : 65535;
      }
      [prev, row] = [row, prev];
      filled = stride - 1;
      y++;
    }
  });
  check(y === h);
  return { width: orientation >= 5 ? h : w, height: orientation >= 5 ? w : h, data };
}

function chunk(tag: string, payload: Uint8Array) {
  const bytes = new Uint8Array(payload.length + 12), view = new DataView(bytes.buffer);
  view.setUint32(0, payload.length);
  for (let i = 0; i < 4; i++) bytes[4 + i] = tag.charCodeAt(i);
  bytes.set(payload, 8);
  view.setUint32(bytes.length - 4, crc(bytes, 4, bytes.length - 4));
  return new Blob([bytes]);
}

export function encodePng16({ width, height, data }: Frame16): Blob {
  checkSize(width, height);
  check(data instanceof Uint16Array && data.length === width * height * 4, "Expected RGBA16 pixels.");
  const header = new Uint8Array(13), view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([16, 6], 8);
  const parts: BlobPart[] = [signature, chunk("IHDR", header), chunk("sRGB", Uint8Array.of(1))];
  const stream = new Zlib({ level: 1 }, (bytes) => parts.push(chunk("IDAT", bytes)));
  // Subtract the previous pixel byte by byte. Keep only a single scanline
  // alongside the source and compressed chunks, even for large camera files.
  const row = new Uint8Array(width * 8 + 1);
  row[0] = 1;
  for (let y = 0, i = 0; y < height; y++) {
    for (let p = 1; p < row.length; p += 2, i++) {
      const sample = data[i], left = p > 8 ? data[i - 4] : 0;
      row[p] = (sample >>> 8) - (left >>> 8);
      row[p + 1] = sample - left;
    }
    stream.push(row, y === height - 1);
  }
  parts.push(chunk("IEND", new Uint8Array()));
  return new Blob(parts, { type: "image/png" });
}
