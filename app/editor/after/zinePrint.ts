// One full-bleed image on one landscape A4 page. Keep the JPEG bytes intact,
// count stream lengths in bytes and use exact PDF points for all four folds.
export function a4Document(jpeg: Uint8Array<ArrayBuffer>, width: number, height: number) {
  const parts: BlobPart[] = [];
  const encoder = new TextEncoder();
  const offsets: number[] = [];
  let length = 0;
  const append = (part: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    length += bytes.byteLength;
    parts.push(bytes);
  };
  const object = (dictionary: string, data?: Uint8Array<ArrayBuffer>) => {
    offsets.push(length);
    append(`${offsets.length} 0 obj\n<< ${dictionary}`);
    if (data) {
      append(` /Length ${data.byteLength} >>\nstream\n`);
      append(data);
      append("\nendstream");
    } else append(" >>");
    append("\nendobj\n");
  };
  const page = "841.8898 595.2756";
  append("%PDF-1.4\n%âãÏÓ\n");
  object("/Type /Catalog /Pages 2 0 R");
  object("/Type /Pages /Kids [3 0 R] /Count 1");
  object(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${page}] /Resources << /XObject << /Print 4 0 R >> >> /Contents 5 0 R`);
  object(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, jpeg);
  object("", encoder.encode("q\n841.8898 0 0 595.2756 0 0 cm\n/Print Do\nQ"));
  const xref = length;
  append(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

export async function zinePdf(sheet: HTMLCanvasElement) {
  const jpg = await new Promise<Blob>((resolve, reject) =>
    sheet.toBlob(blob => blob?.type === "image/jpeg" ? resolve(blob) : reject(new Error("Encoding failed")), "image/jpeg", .98));
  return a4Document(new Uint8Array(await jpg.arrayBuffer()), sheet.width, sheet.height);
}

// Prepare the sheet synchronously in the click handler so mobile browsers keep
// user activation. A separate document keeps editor controls off the print.
export function printZine(frame: HTMLIFrameElement, sheet: HTMLCanvasElement) {
  const doc = frame.contentDocument;
  if (!doc || !frame.contentWindow) throw new Error("Printing unavailable");
  doc.title = "Silvergrain Pocket Zine";
  const css = doc.createElement("style");
  css.textContent = `
    @page { size: A4 landscape; margin: 0; }
    html, body { margin: 0; }
    canvas { display: block; width: 297mm; height: 210mm; print-color-adjust: exact; }
  `;
  doc.head.replaceChildren(css);
  const print = doc.createElement("canvas");
  print.width = sheet.width;
  print.height = sheet.height;
  print.getContext("2d")!.drawImage(sheet, 0, 0);
  doc.body.replaceChildren(print);
  frame.contentWindow.print();
}
