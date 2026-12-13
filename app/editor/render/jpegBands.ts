// A horizontal strip starts on an 8×8 block boundary. A JPEG restart
// marker at each join resets all three DC predictors, just like starting
// a fresh encoder. Only the current strip and compressed output are held.
const hex = (value: string) => Uint8Array.from(value.match(/../g)!, s => parseInt(s, 16));
const scan = hex("ffda000c03010002110311003f00");
const components = hex("03011100021101031101");
const end = hex("ffd9");

// Standard baseline JPEG luminance and chrominance Huffman tables.
// Each segment contains the table ID, counts by bit length, then symbols.
const fixedTables = [
  hex("ffc4001f0000010501010101010100000000000000000102030405060708090a0b"),
  hex("ffc4001f0100030101010101010101010000000000000102030405060708090a0b"),
  hex("ffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa"),
  hex("ffc400b51100020102040403040705040400010277000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa"),
];

function check(ok: boolean): asserts ok {
  if (!ok) throw Error("The JPEG encoder returned an incompatible or incomplete band.");
}

function same(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

function word(bytes: Uint8Array, i: number) {
  return (bytes[i] << 8) | bytes[i + 1];
}

// Canonical codes in a DHT segment. Several tables may share one segment.
function visitTables(
  bytes: Uint8Array,
  visit: (index: number, symbol: number, code: number, length: number) => void,
) {
  for (let pos = 0; pos < bytes.length;) {
    check(pos + 17 <= bytes.length);
    const id = bytes[pos++];
    check(id === 0 || id === 1 || id === 16 || id === 17);
    const index = (id >> 4) * 2 + (id & 1);
    const counts = bytes.subarray(pos, pos + 16);
    pos += 16;
    let code = 0;
    for (let length = 1; length <= 16; length++) {
      const count = counts[length - 1];
      code <<= 1;
      check(code + count < (1 << length) && pos + count <= bytes.length);
      for (let i = 0; i < count; i++) visit(index, bytes[pos++], code++, length);
    }
  }
}

const encodeCodes = Array.from({ length: 4 }, () => new Uint32Array(256));
for (const segment of fixedTables)
  visitTables(segment.subarray(4), (index, symbol, code, length) => {
    encodeCodes[index][symbol] = (length << 16) | code;
  });

// Accept only the pinned codec's single interleaved baseline 4:4:4 scan.
// Quantizers, metadata and component selectors must match across strips.
function parse(bytes: Uint8Array, width: number, rows: number, height: number) {
  check(word(bytes, 0) === 0xffd8 && word(bytes, bytes.length - 2) === 0xffd9);
  const prefix = [0xff, 0xd8];
  const lookup = Array.from({ length: 4 }, () => new Uint16Array(65536));
  let frame = false, quantizers = 0;
  for (let p = 2; p < bytes.length;) {
    const marker = word(bytes, p), n = word(bytes, p + 2);
    const next = p + 2 + n;
    check(n >= 2 && next <= bytes.length - 2);
    const body = bytes.subarray(p + 4, next);
    if (marker === 0xffda) {
      check(frame && quantizers === 3 && same(bytes.subarray(p, next), scan));
      check(lookup.every(table => table[0] !== 0));
      return { prefix: Uint8Array.from(prefix), lookup, offset: next };
    }
    if (marker === 0xffc4) {
      visitTables(body, (index, symbol, code, length) => {
        const start = code << (16 - length);
        check(lookup[index][start] === 0 && encodeCodes[index][symbol] !== 0);
        lookup[index].fill((length << 8) | symbol, start, (code + 1) << (16 - length));
      });
    } else {
      if (marker === 0xffc0) {
        check(!frame && body[0] === 8 && word(body, 1) === rows && word(body, 3) === width);
        check(same(body.subarray(5), components));
        body[1] = height >> 8;
        body[2] = height & 255;
        frame = true;
      } else if (marker === 0xffdb) {
        check(body.length % 65 === 0);
        for (let i = 0; i < body.length; i += 65) {
          const id = body[i];
          check(id < 2 && !(quantizers & (1 << id)) && !body.subarray(i + 1, i + 65).includes(0));
          quantizers |= 1 << id;
        }
      } else {
        check(marker === 0xffe0 && p === 2 && n === 16);
      }
      prefix.push(...bytes.subarray(p, next));
    }
    p = next;
  }
  throw Error("The JPEG band has no image scan.");
}

// MozJPEG can emit image-specific Huffman tables even with optimization
// disabled. Copy the exact quantized coefficient amplitudes while rewriting
// just their prefix codes. No pixel decoding or second quantization occurs.
function transcode(bytes: Uint8Array, { lookup, offset }: ReturnType<typeof parse>, blocks: number) {
  const limit = bytes.length - 2;
  let input = 0, remaining = 0, output = 0, pending = 0, size = 0;
  let data = new Uint8Array(Math.max(4096, bytes.length));
  function fill() {
    while (remaining < 16 && offset < limit) {
      const value = bytes[offset++];
      if (value === 255) check(bytes[offset++] === 0);
      input = (input << 8) | value;
      remaining += 8;
    }
  }
  function emit(value: number, length: number) {
    output = (output << length) | value;
    pending += length;
    while (pending >= 8) {
      if (size + 2 > data.length) {
        const next = new Uint8Array(data.length * 2);
        next.set(data);
        data = next;
      }
      pending -= 8;
      const value = (output >>> pending) & 255;
      data[size++] = value;
      if (value === 255) data[size++] = 0;
    }
  }
  function copy(index: number) {
    if (remaining < 16) fill();
    const head = remaining >= 16 ? input >>> (remaining - 16) : input << (16 - remaining);
    const entry = lookup[index][head & 65535];
    const symbol = entry & 255, length = entry >> 8;
    check(length > 0 && length <= remaining);
    remaining -= length;
    const replacement = encodeCodes[index][symbol];
    emit(replacement & 65535, replacement >>> 16);
    const extra = symbol & 15;
    if (extra) {
      if (remaining < extra) fill();
      check(remaining >= extra);
      remaining -= extra;
      emit((input >>> remaining) & ((1 << extra) - 1), extra);
    }
    return symbol;
  }
  for (let block = 0; block < blocks; block++) {
    for (let channel = 0; channel < 3; channel++) {
      const table = channel === 0 ? 0 : 1;
      copy(table);
      for (let k = 1; k < 64;) {
        const symbol = copy(2 + table);
        if (symbol === 0) break;
        k += (symbol >> 4) + 1;
        check(k <= 64);
      }
    }
  }
  check(offset === limit && remaining < 8 && (input & ((1 << remaining) - 1)) === (1 << remaining) - 1);
  if (pending) emit((1 << (8 - pending)) - 1, 8 - pending);
  return new Blob([data.subarray(0, size)]);
}

export class JpegBands {
  private readonly parts: BlobPart[] = [];
  private prefix?: Uint8Array;
  private rows = 0;
  private bandHeight = 0;
  private index = 0;
  private busy = false;

  constructor(private readonly width: number, private readonly height: number, private readonly quality: number) {
    if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 65500) || !Number.isFinite(quality))
      throw Error("Invalid JPEG dimensions or quality.");
  }

  async append(canvas: HTMLCanvasElement): Promise<void> {
    if (this.busy) throw Error("Wait for the current JPEG band to finish.");
    const rows = canvas.height;
    const final = rows === this.height - this.rows;
    const interval = Math.ceil(this.width / 8) * Math.ceil(rows / 8);
    if (canvas.width !== this.width || rows < 1 || rows > this.height - this.rows || interval > 65535 ||
      (!final && rows % 8 !== 0) || (this.bandHeight && rows !== Math.min(this.bandHeight, this.height - this.rows)))
      throw Error("Invalid JPEG band dimensions or restart interval.");
    this.busy = true;
    try {
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw Error("Cannot read JPEG band pixels.");
      const pixels = context.getImageData(0, 0, this.width, rows);
      const { default: encode } = await import("@jsquash/jpeg/encode.js");
      const percent = Math.round(Math.max(0, Math.min(1, this.quality)) * 100);
      const encoded = new Uint8Array(await encode(pixels, {
        quality: percent >= 90 ? 100 : percent,
        chroma_quality: 100,
        separate_chroma_quality: true,
        auto_subsample: false,
        chroma_subsample: 1,
        progressive: false,
        baseline: true,
        optimize_coding: false,
        arithmetic: false,
        trellis_opt_table: false,
      }));
      const header = parse(encoded, this.width, rows, this.height);
      if (this.prefix) check(same(this.prefix, header.prefix));
      const entropy = transcode(encoded, header, interval);
      if (!this.prefix) {
        this.prefix = header.prefix;
        this.bandHeight = rows;
        this.parts.push(header.prefix, ...fixedTables, new Uint8Array([255, 221, 0, 4, interval >> 8, interval]), scan);
      } else {
        this.parts.push(new Uint8Array([255, 208 + ((this.index - 1) & 7)]));
      }
      this.parts.push(entropy);
      this.index++;
      this.rows += rows;
    } finally {
      this.busy = false;
    }
  }

  finish(): Blob {
    if (this.busy || this.rows !== this.height) throw Error("The JPEG export is missing rows.");
    return new Blob([...this.parts, end], { type: "image/jpeg" });
  }
}
