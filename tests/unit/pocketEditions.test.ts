import { afterEach, expect, test, vi } from "vitest";
import { editionFilename, editionMarks, editionTitle } from "../../app/editor/after/edition";
import { imposeZine } from "../../app/editor/after/zineRenderer";
import { a4Document, zinePdf } from "../../app/editor/after/zinePrint";

afterEach(() => { vi.unstubAllGlobals(); });

test("edition lettering is bounded and filenames cannot carry a directory or a malformed code point", () => {
  expect(editionTitle(" \t")).toBe("Untitled");
  expect(editionTitle("  Blue   hour ")).toBe("Blue hour");
  expect(editionTitle("🌻".repeat(25))).toBe("🌻".repeat(24));
  expect(editionFilename("...")).toBe("Silvergrain");
  const name = editionFilename("../A:B\\C\ud800\u202e");
  expect(name).toBe("-A-B-C--");
  expect(() => encodeURIComponent(name)).not.toThrow();
});

test("the private and public print share the same mark independent of the cover photograph", () => {
  const proof = editionMarks("  Firebird  ", "Time Brush");
  expect(proof).toMatchObject({ code: "B583E777", serial: "936" });
  expect(editionMarks("Firebird", "TIME BRUSH")).toEqual(proof);
  expect(editionMarks("Another edit", "Time Brush").code).not.toBe(proof.code);
});

test("folding the single sheet brings the front and back covers together and keeps all spreads upright", () => {
  const pages = Array.from({ length: 8 }, () => ({} as HTMLCanvasElement));
  const placements: number[][] = [];
  const cuts: number[][] = [];
  let x = 0, y = 0, angle = 0;
  const draw = {
    save() {},
    restore() { x = y = angle = 0; },
    translate(a:number, b:number) { x = a; y = b; },
    rotate(radians:number) { angle = radians; },
    drawImage(canvas: HTMLCanvasElement) { placements.push([pages.indexOf(canvas) + 1, x, y, angle]); },
    beginPath() {}, setLineDash() {}, stroke() {},
    moveTo(a:number, b:number) { x = a; y = b; },
    lineTo(a:number, b:number) { if (Math.abs(a - x) > 100) cuts.push([x, y, a, b]); },
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => draw }) });
  const sheet = imposeZine(pages);
  expect([sheet.width, sheet.height]).toEqual([2560, 1810]);
  expect(placements).toEqual([
    [5,640,905,Math.PI], [4,1280,905,Math.PI], [3,1920,905,Math.PI], [2,2560,905,Math.PI],
    [6,0,905,0], [7,640,905,0], [8,1280,905,0], [1,1920,905,0],
  ]);
  expect(cuts).toEqual([[640,905,1920,905]]);
});

test("the A4 document has one page, byte-accurate cross references and an unmodified image stream", async () => {
  const data = new Uint8Array([0xff,0xd8,0x00,0x7f,0xff,0xd9]);
  const pdf = a4Document(data, 2560, 1810);
  expect(pdf.type).toBe("application/pdf");
  const bytes = Buffer.from(await pdf.arrayBuffer());
  const source = bytes.toString("latin1");
  const offset = Number(source.match(/startxref\n(\d+)\n/)![1]);
  expect(source.slice(offset)).toMatch(/^xref\n0 6/);
  const entries = source.slice(offset).split("\n").slice(3,8);
  entries.forEach((entry, index) => {
    expect(source.slice(Number(entry.slice(0,10)), Number(entry.slice(0,10)) + 7)).toBe((index + 1) + " 0 obj");
  });
  expect(source).toContain("/Count 1");
  expect(source).toContain("/MediaBox [0 0 841.8898 595.2756]");
  expect(source).toContain("/Width 2560 /Height 1810");
  expect(source).toContain("/DCTDecode /Length 6");
  expect(bytes.indexOf(data)).toBe(source.indexOf("stream\n") + 7);
});

test("a browser falling back to PNG cannot produce a malformed PDF", async () => {
  const sheet = { toBlob: (receive: BlobCallback) => receive(new Blob([], {type:"image/png"})) };
  await expect(zinePdf(sheet as HTMLCanvasElement)).rejects.toThrow("Encoding failed");
});
