import type { TextOverlaySettings } from "../../components/CinematicTextOverlay";
import { cropSize } from "../../lib/cropGeometry";
import type { PhotoCrop, WatermarkSettings } from "../../types/editor";
import { drawTitles, loadTitleFonts } from "../text/titleEngine";
import { hasVisibleTitles, resolveTitles } from "../text/titleModel";

// The same crop used by the live stage, before rounding each encoded edge
// independently. A half pixel can be enough to wrap a caption.
export function overlayAspect(source: { width: number; height: number }, crop: PhotoCrop): number {
  const { width, height } = cropSize(source.width, source.height, crop);
  return width / height;
}

function layoutHeightFor(width: number, height: number, aspect?: number): number {
  return aspect && Number.isFinite(aspect) && aspect > 0 && aspect !== width / height ? width / aspect : height;
}

export interface OverlayRenderInput {
  text: TextOverlaySettings;
  watermark: WatermarkSettings;
}

// Matte bars and the gradient behind titles can be used on their own.
export function hasVisibleOverlays(input: OverlayRenderInput): boolean {
  const titles = resolveTitles(input.text);
  return hasVisibleTitles(titles) || titles.scrim > 0 || (input.watermark.enabled && input.watermark.text.trim().length > 0);
}

const overlayLayerCache = new Map<string, HTMLCanvasElement>();
const MAX_OVERLAY_CACHE_ENTRIES = 3;
// A few large exports can otherwise retain hundreds of megabytes each.
const MAX_CACHED_PIXELS = 8_000_000;
let cachedPixels = 0;

const anchor = (position: WatermarkSettings["position"], width: number, height: number): { x: number; y: number; align: CanvasTextAlign; baseline: CanvasTextBaseline } => {
  const insetX = width * 0.04;
  const insetY = height * 0.04;
  switch (position) {
    case "top-left": return { x: insetX, y: insetY, align: "left", baseline: "top" };
    case "top-right": return { x: width - insetX, y: insetY, align: "right", baseline: "top" };
    case "bottom-left": return { x: insetX, y: height - insetY, align: "left", baseline: "bottom" };
    case "bottom-right": return { x: width - insetX, y: height - insetY, align: "right", baseline: "bottom" };
    default: return { x: width / 2, y: height / 2, align: "center", baseline: "middle" };
  }
};

export function ensureOverlayFonts(input: OverlayRenderInput, includeTrack = false): Promise<void> {
  return loadTitleFonts(resolveTitles(input.text), input.watermark.enabled ? input.watermark.text : "", includeTrack);
}

function drawOverlaysDirect(ctx: CanvasRenderingContext2D, width: number, height: number, input: OverlayRenderInput): void {
  const scale = Math.min(width, height);
  drawTitles(ctx, resolveTitles(input.text), width, height);

  const watermark = input.watermark;
  if (watermark.enabled && watermark.text.trim()) {
    const point = anchor(watermark.position, width, height);
    ctx.save();
    ctx.globalAlpha = watermark.opacity;
    ctx.fillStyle = watermark.color ?? "#ffffff";
    ctx.textAlign = point.align;
    ctx.textBaseline = point.baseline;
    ctx.shadowColor = "rgba(0,0,0,0.92)";
    ctx.shadowBlur = scale * 0.018;
    ctx.font = `600 ${Math.max(1, scale * (0.018 + watermark.size * 0.045))}px Inter, sans-serif`;
    if (watermark.repeat) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.translate(width/2,height/2);
      ctx.rotate(-Math.PI/7);
      const radius = Math.hypot(width,height)/2;
      const spacing = Math.max(scale*.32,Math.min(scale*.72,ctx.measureText(watermark.text).width+scale*.1));
      const pitch = Math.max(scale*.23,radius/48);
      for(let row=-Math.ceil(radius/pitch);row<=radius/pitch;row++)
        for(let x=-radius-spacing+(row%2)*spacing/2;x<=radius+spacing;x+=Math.max(spacing,radius/48))
          ctx.fillText(watermark.text,x,row*pitch,spacing*.87);
    } else ctx.fillText(watermark.text, point.x, point.y,width*.92);
    ctx.restore();
  }
}

/** Draw in document space, clipping to one JPEG band. Never cache a
 * full-resolution transparent canvas on this memory-limited path. */
export function renderOverlayBand(ctx: CanvasRenderingContext2D, width: number, height: number, top: number, input: OverlayRenderInput, aspect?: number) {
  if (!hasVisibleOverlays(input)) return;
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = ctx.canvas.height;
  const g = layer.getContext("2d");
  if (!g) throw new Error("Cannot allocate an overlay strip. Choose a smaller scale.");
  try {
    // Band offsets are physical pixels, while layout uses the exact crop.
    const layoutHeight = layoutHeightFor(width, height, aspect);
    g.translate(0, -top);
    if (height !== layoutHeight) g.scale(1, height / layoutHeight);
    drawOverlaysDirect(g, width, layoutHeight, input);
    ctx.drawImage(layer, 0, 0);
  } finally { layer.width = layer.height = 1; }
}

/** Cache by both physical pixels and layout aspect, including scaled copies. */
export function renderOverlays(ctx: CanvasRenderingContext2D, width: number, height: number, input: OverlayRenderInput, aspect?: number): void {
  if (!hasVisibleOverlays(input)) return;
  const layoutHeight = layoutHeightFor(width, height, aspect);
  const pixels = width * height;
  const key = `${width}x${height}:${layoutHeight}:${JSON.stringify(input)}`;
  const cached = overlayLayerCache.get(key);
  if (cached) {
    ctx.drawImage(cached, 0, 0);
    return;
  }
  while (overlayLayerCache.size && (overlayLayerCache.size >= MAX_OVERLAY_CACHE_ENTRIES || cachedPixels + pixels > MAX_CACHED_PIXELS)) {
    const [oldest, layer] = overlayLayerCache.entries().next().value!;
    overlayLayerCache.delete(oldest);
    cachedPixels -= layer.width * layer.height;
    layer.width = layer.height = 1;
  }
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  try {
    const layerContext = layer.getContext("2d");
    if (!layerContext) throw new Error("Overlay layer compositor initialization failed.");
    if (height !== layoutHeight) layerContext.scale(1, height / layoutHeight);
    drawOverlaysDirect(layerContext, width, layoutHeight, input);
    ctx.drawImage(layer, 0, 0);
    if (pixels <= MAX_CACHED_PIXELS) {
      overlayLayerCache.set(key, layer);
      cachedPixels += pixels;
    }
  } finally {
    if (!overlayLayerCache.has(key)) layer.width = layer.height = 1;
  }
}
