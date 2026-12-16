import { editionTitle, printFace, type PrintFace, type Stock } from "./edition";

/* Eight leaves in reading order. All type and ornaments stay in the print,
 independent of the size and viewing angle of the onscreen booklet. */
export function zinePages(photos: HTMLImageElement[], label: string, scheme: Stock) {
  const { paper, ink, accent } = scheme;
  const title = editionTitle(label);
  function lightness(hex: string) {
    const rgb = hex.slice(1);
    const digits = rgb.length === 3 ? rgb.replace(/./g, digit => digit + digit) : rgb;
    return [.2126, .7152, .0722].reduce((Y, weight, i) => {
      const v = parseInt(digits.slice(i * 2, i * 2 + 2), 16) / 255;
      return Y + weight * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    }, .05);
  }
  const ratio = (color: string) => Math.max(lightness(accent) / lightness(color), lightness(color) / lightness(accent));
  const overAccent = ratio(paper) > ratio(ink) ? paper : ink;
  const pages: HTMLCanvasElement[] = [];
  let g!: CanvasRenderingContext2D;
  function page(color: string) {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 905;
    pages.push(c);
    g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    box(0, 0, 640, 905, color);
  }

  function box(x: number, y: number, w: number, h: number, color: string) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }

  function point(x: number, y: number, r: number, color: string) {
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fillStyle = color;
    g.fill();
  }

  function type(text: string, x: number, y: number, size: number, color: string, font: PrintFace = 'Mono', width = 578, align: CanvasTextAlign = 'left') {
    g.fillStyle = color;
    g.font = printFace(font, size);
    g.textBaseline = 'alphabetic';
    g.textAlign = align;
    g.fillText(text, x, y, width);
  }

  // Anchor a crop to the same point of the source at any zoom, including
  // on half-resolution copies used for the interactive preview.
  function shot(i: number, x: number, y: number, w: number, h: number, u = .5, v = .5, zoom = 1) {
    const src = photos[i];
    const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
    const f = Math.min(sw / w, sh / h) / zoom;
    const cropX = Math.max(0, Math.min(sw - w * f, u * sw - w * f * .5));
    const cropY = Math.max(0, Math.min(sh - h * f, v * sh - h * f * .5));
    g.drawImage(src, cropX, cropY, w * f, h * f, x, y, w, h);
  }

  // Geometric blossom cut from six offset ellipses, like a turning rim.
  function bloom(x: number, y: number, r: number, color: string, cut: string) {
    g.save();
    g.translate(x, y);
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      g.beginPath();
      g.ellipse(r * .47, 0, r * .53, r * .25, -.41, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
    point(0, 0, r * .143, cut);
    g.restore();
  }

  function index(i: number, caption: string, fg: string, mark: string) {
    type('0' + i + '   /   ' + caption, 32, 866, 17, fg);
    for (let a = 1; a <= 6; a++) {
      if (a === i)
        point(494 + a * 18, 860, 7, mark);
      else
        point(494 + a * 18, 860, 3, fg);
    }
  }

  // Optical bounds keep short names large. Balance multiword titles by
  // measured width, not by character count. No line breaks inside words.
  function nameplate() {
    const t = title.toUpperCase();
    g.font = printFace("Condensed", 160);
    const measure = (s: string) => g.measureText(s).width;
    const words = t.split(' ');
    let lines = [t], tight = Infinity;
    if (measure(t) > 970) {
      for (let j = 1; j < words.length; j++) {
        const pair = [words.slice(0, j).join(' '), words.slice(j).join(' ')];
        const metric = Math.max(...pair.map(measure));
        if (metric < tight) {
          lines = pair;
          tight = metric;
        }
      }
    }
    const h = lines.length === 2 ? 90 : 137;
    const cell = h + 8;
    const top = lines.length === 2 ? 87 : 90;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const scaleX = Math.min(1.8, 572 / Math.max(1, ...lines.map(measure)));
    lines.forEach((line, n) => {
      const m = g.measureText(line);
      const sy = h / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      g.save();
      g.translate(30, top + n * cell);
      g.scale(scaleX, sy);
      g.fillStyle = ink;
      g.fillText(line, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
      g.restore();
    });
    return top + lines.length * cell + 14;
  }

  // 1 · Cover. The final frame is cropped like a jacket illustration.
  page(paper);
  type('Silvergrain', 29, 52, 31, ink, 'Grotesk');
  type('POCKET EDITIONS     /     01', 608, 49, 17, ink, 'Mono', 300, 'right');
  box(32, 66, 576, 2, ink);
  const edge = nameplate();
  shot(5, 32, edge, 576, 828 - edge, .55, .495);
  point(530, 743, 59, accent);
  bloom(530, 743, 46, overAccent, accent);
  type('A STUDY IN SIX FRAMES', 32, 874, 18, ink);
  type('01—06', 608, 874, 18, ink, 'Mono', 150, 'right');
  // 2–3 · Distances. Keep every edge of the source in view opposite a cropped detail.
  page(paper);
  box(32, 43, 576, 2, ink);
  type('The original', 31, 143, 103, ink, 'Serif');
  const original = photos[0];
  const scale = Math.min(504 / original.naturalWidth, 630 / original.naturalHeight);
  const w = original.naturalWidth * scale, h = original.naturalHeight * scale;
  g.drawImage(original, 320 - w / 2, 491 - h / 2, w, h);
  index(1, 'FULL FRAME', ink, accent);
  page(ink);
  shot(1, 0, 0, 640, 526, .261, .525, 2.85);
  type('02', 25, 746, 254, paper, 'Condensed');
  bloom(489, 654, 112, accent, ink);
  type('Look closer.', 33, 793, 42, paper, 'Grotesk');
  box(32, 820, 576, 1, paper);
  index(2, 'DETAIL', paper, accent);
  // 4–5 · Diptych of two treatments, each with a second sliver of the frame.
  page(paper);
  type('Light', 25, 178, 174, ink, 'Grotesk', 522);
  point(568, 58, 31, accent);
  shot(2, 0, 216, 640, 444, .377, .177, 1.65);
  shot(2, 0, 670, 640, 130, .36, .415, 1.65);
  index(3, 'UPPER FRAME', ink, accent);
  page(ink);
  type('Shadow', 25, 178, 154, paper, 'Grotesk', 584);
  shot(3, 0, 216, 640, 444, .612, .656, 1.57);
  shot(3, 0, 670, 640, 130, .612, .871, 1.57);
  index(4, 'LOWER FRAME', paper, accent);
  // 6–7 · A circular proof against the full-bleed final print.
  page(paper);
  type('Penultimate', 29, 113, 102, ink, 'Serif', 586);
  box(32, 146, 576, 2, ink);
  const cx = 320, cy = 476;
  g.save();
  g.beginPath();
  g.arc(cx, cy, 282, 0, Math.PI * 2);
  g.clip();
  shot(4, cx - 282, cy - 282, 564, 564, .52, .49);
  g.restore();
  for (let i = 0; i < 36; i++) {
    g.save();
    g.translate(cx, cy);
    g.rotate(i * Math.PI / 18);
    box(-1, -302, 2, i % 3 === 0 ? 13 : 6, ink);
    g.restore();
  }
  bloom(544, 687, 61, accent, ink);
  index(5, 'ROUND PROOF', ink, accent);
  page(ink);
  shot(5, 0, 0, 640, 905, .54, .5);
  // 8 · Colophon. A large cropped printer's flower wraps into the edge.
  page(accent);
  bloom(335, 187, 367, overAccent, accent);
  box(32, 583, 576, 2, overAccent);
  type(title, 31, 671, 77, overAccent, 'Serif', 574);
  type('06   /   FINAL PRINT', 33, 720, 18, overAccent);
  type('A SILVERGRAIN EDITION', 33, 756, 18, overAccent);
  box(32, 797, 576, 2, overAccent);
  type('Silvergrain', 30, 866, 46, overAccent, 'Grotesk');
  type('END', 608, 864, 20, overAccent, 'Mono', 120, 'right');
  return pages;
}

/* Landscape A4 at about 219 ppi. The slit connects the two outer quarter
 folds along the horizontal centre. Keep registration marks inside paper. */
export function imposeZine(pages: HTMLCanvasElement[]) {
  const sheet = document.createElement('canvas');
  sheet.width = 2560;
  sheet.height = 1810;
  const g = sheet.getContext('2d')!;
  [5, 4, 3, 2, 6, 7, 8, 1].forEach((number, i) => {
    const x = (i % 4) * 640;
    g.save();
    if (i < 4) {
      g.translate(x + 640, 905);
      g.rotate(Math.PI);
    }
    else
      g.translate(x, 905);
    g.drawImage(pages[number - 1], 0, 0, 640, 905);
    g.restore();
  });
  function stroke(points: number[][], dashes: number[], opacity: number) {
    g.save();
    g.setLineDash(dashes);
    g.beginPath();
    for (const [x1, y1, x2, y2] of points) {
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    for (const [width, color] of [[2.6, 'white'], [1.15, 'black']] as const) {
      g.globalAlpha = opacity;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.restore();
  }
  const ticks = [[0, 905, 14, 905], [2546, 905, 2560, 905]];
  for (const x of [640, 1280, 1920])
    ticks.push([x, 0, x, 14], [x, 1796, x, 1810]);
  stroke(ticks, [], .46);
  stroke([[640, 905, 1920, 905]], [10, 8], .56);
  stroke([[640, 895, 640, 915], [1920, 895, 1920, 915]], [], .72);
  return sheet;
}
