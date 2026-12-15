import { drawLayer, layoutLayer, loadTitleFonts } from "./titleEngine";
import { DEFAULT_TITLES, type TitleLayer } from "./titleModel";
import { hasInk } from "./stickers";

/** Render independently of the photograph, preserving this crop's line breaks.
 * Scan the alpha channel rather than guessing the outline, glow or italic overhang. */
export async function stickerPNG(input: TitleLayer, aspect: number) {
  const layer = { ...input, enabled: true, x: 0.5, y: 0.5 };
  if (!hasInk(layer) || layer.opacity === 0) throw new Error("Give this layer some visible ink before saving.");
  await loadTitleFonts({ ...DEFAULT_TITLES, layers: [layer] });
  const buffer = document.createElement("canvas");
  const g = buffer.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("Could not prepare the sticker.");
  const size = 2560;
  buffer.width = buffer.height = size;
  const measure = (s: string, f: string) => {
    g.font = f;
    return g.measureText(s).width;
  };
  const initial = layoutLayer(layer, 1000, 1000 / aspect, measure);
  const b = initial.bounds;
  const extent = Math.max(1000 * (b.x1 - b.x0), (1000 * (b.y1 - b.y0)) / aspect, 1);
  const w =
    (1000 * size) /
    (extent * 1.18 +
      initial.px * (initial.style.glow ? 4.4 : ["echo", "glitch"].includes(initial.style.finish) ? 2.8 : 1.3));
  g.translate((size - w) / 2, (size - w / aspect) / 2);
  drawLayer(g, layer, layoutLayer(layer, w, w / aspect, measure));
  const bytes = g.getImageData(0, 0, size, size).data;
  let left = size,
    top = size,
    right = 0,
    bottom = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!bytes[(y * size + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (left > right) throw new Error("The sticker is empty.");
  const c = document.createElement("canvas");
  const width = right - left + 1,
    height = bottom - top + 1;
  c.width = width + 32;
  c.height = height + 32;
  c.getContext("2d")!.drawImage(buffer, left, top, width, height, 16, 16, width, height);
  buffer.width = buffer.height = 1;
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed."))), "image/png"),
  );
}
