import * as THREE from 'three';
import { IntaglioRenderer } from './IntaglioRenderer';
import { EditorSettings } from '../../types/editor';
import type { TextOverlaySettings } from '../../components/CinematicTextOverlay';
import type { WatermarkSettings } from '../../types/editor';
import { ensureOverlayFonts, renderOverlays } from './overlayCompositor';
import { encodeCanvasWasm } from './wasmCodecs';
import { hasCreativeEffects } from '../effects/settings';
import { cropSize } from '../../lib/cropGeometry';
import { glowPadding } from './glowLayout';
import { dimensionsFromRenderInput } from './RenderPass';

export interface ExportOptions {
  gradeGraph?: import("../../types/document").GradeGraph;
  format: 'image/jpeg' | 'image/png' | 'image/webp';
  quality?: number; // 0 to 1
  scale?: number;   // multiplier relative to original image size
  width?: number;   // explicit target width
  height?: number;  // explicit target height
  /** Optional smaller tile size for render qualification. */
  maxTileSize?: number;
  signal?: AbortSignal;
  overlays?: { text: TextOverlaySettings; watermark: WatermarkSettings };
  tileInfo?: {
    fullWidth: number;
    fullHeight: number;
    offsetX: number;
    offsetY: number;
    tileWidth: number;
    tileHeight: number;
  };
}

export class ExportEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private canvas: HTMLCanvasElement | null = null;

  constructor() {
    // Lazy initialize offscreen renderer when needed
  }

  private getRenderer(width: number, height: number): THREE.WebGLRenderer {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
    }

    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    if (this.canvas.width !== width || this.canvas.height !== height) this.renderer.setSize(width, height, false);

    return this.renderer;
  }

  /**
   * Render settings onto source image texture at full resolution and export as a Blob
   */
  public async exportImage(
    sourceTexture: THREE.Texture,
    settings: EditorSettings,
    options: ExportOptions
  ): Promise<Blob> {
    throwIfCancelled(options.signal);
    const img = sourceTexture.image as HTMLImageElement | undefined;
    const imgWidth = img?.width || 1920;
    const imgHeight = img?.height || 1080;

    const cropped = cropSize(imgWidth, imgHeight, settings.crop, options.scale || 1.0);
    const targetWidth = options.width || cropped.width;
    const targetHeight = options.height || cropped.height;

    const renderer = this.getRenderer(1, 1);
    const hardwareLimit = renderer.capabilities.maxTextureSize || 4096;
    const creative = Boolean(settings.secondExposure) || hasCreativeEffects(settings.creativeEffects);
    // Refraction, mirror effects and sorting can read anywhere in the frame.
    // Rendering those against independent tiles would introduce visible cuts.
    if (creative && (targetWidth > hardwareLimit || targetHeight > hardwareLimit)) {
      throw new Error(`Creative effects require a full-frame render. Choose an export with a longest edge of ${hardwareLimit}px or less.`);
    }
    const touch = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
    if (touch && targetWidth * targetHeight > (creative ? 6_000_000 : 16_000_000)) {
      throw new Error("This output is too large for mobile memory. Choose a smaller scale or Save a 2048 px copy.");
    }
    const maxTextureSize = creative ? hardwareLimit : Math.min(hardwareLimit, options.maxTileSize ?? (touch ? 1024 : 2048));

    // Check if tiling is needed
    if (targetWidth > maxTextureSize || targetHeight > maxTextureSize) {
      return this.exportTiled(sourceTexture, settings, options, targetWidth, targetHeight, maxTextureSize);
    }

    const renderCanvas = this.renderRegion(sourceTexture, settings, options, targetWidth, targetHeight);
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = targetWidth;
    exportCanvas.height = targetHeight;
    const exportContext = exportCanvas.getContext('2d', { willReadFrequently: true });
    if (!exportContext) throw new Error('Output staging canvas initialization failed');
    exportContext.drawImage(renderCanvas, 0, 0);
    if (options.overlays) {
      await ensureOverlayFonts(options.overlays);
      throwIfCancelled(options.signal);
      renderOverlays(exportContext, targetWidth, targetHeight, options.overlays);
    }

    const quality = options.quality ?? 0.92;
    throwIfCancelled(options.signal);
    return this.encode(exportCanvas, options.format, quality);
  }

  private renderRegion(sourceTexture: THREE.Texture, settings: EditorSettings, options: ExportOptions, targetWidth: number, targetHeight: number) {
    const renderer = this.getRenderer(targetWidth, targetHeight);
    const intaglioRenderer = new IntaglioRenderer();
    try {
      // The graph already encodes sRGB. Draw directly to the canvas to avoid
      // the implicit second transfer curve of a Three.js built-in material.
      intaglioRenderer.render({
        renderer,
        sourceTexture,
        settings,
        gradeGraph: options.gradeGraph,
        target: null,
        width: targetWidth,
        height: targetHeight,
        tile: options.tileInfo ? {
          fullWidth: options.tileInfo.fullWidth,
          fullHeight: options.tileInfo.fullHeight,
          offsetX: options.tileInfo.offsetX,
          offsetY: options.tileInfo.offsetY,
          width: options.tileInfo.tileWidth,
          height: options.tileInfo.tileHeight,
        } : undefined,
      });
    } finally {
      intaglioRenderer.dispose();
    }
    throwIfCancelled(options.signal);

    if (renderer.getContext().isContextLost()) throw new Error("Graphics memory ran out. Choose a smaller export scale.");
    return renderer.domElement;
  }

  /**
   * Tiled render for ultra-high-resolution exports exceeding MAX_TEXTURE_SIZE
   */
  private async exportTiled(
    sourceTexture: THREE.Texture,
    settings: EditorSettings,
    options: ExportOptions,
    totalWidth: number,
    totalHeight: number,
    maxSize: number
  ): Promise<Blob> {
    const stitchCanvas = document.createElement('canvas');
    stitchCanvas.width = totalWidth;
    stitchCanvas.height = totalHeight;
    const stitchCtx = stitchCanvas.getContext('2d', { willReadFrequently: true });
    if (!stitchCtx) throw new Error('Cannot allocate this image. Choose a smaller scale.');

    const baseline = Math.min(128, Math.max(32, Math.ceil(Math.max(totalWidth, totalHeight) * 0.002)));
    const source = dimensionsFromRenderInput(sourceTexture);
    const { width, height } = cropSize(source.width, source.height, settings.crop);
    const glow = glowPadding(settings, options.gradeGraph) * Math.max(totalWidth / width, totalHeight / height);
    const effectOverlap = Math.min(Math.max(0, Math.floor((maxSize - 4) / 8) * 4), Math.ceil(Math.max(baseline, glow) / 4) * 4);
    const coreSize = Math.max(1, Math.floor((maxSize - effectOverlap * 2) / 4) * 4);
    const tilesX = Math.ceil(totalWidth / coreSize);
    const tilesY = Math.ceil(totalHeight / coreSize);

    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        throwIfCancelled(options.signal);
        const coreX = tx * coreSize;
        const coreY = ty * coreSize;
        const coreW = Math.min(coreSize, totalWidth - coreX);
        const coreH = Math.min(coreSize, totalHeight - coreY);
        const leftOverlap = Math.min(effectOverlap, coreX);
        const topOverlap = Math.min(effectOverlap, coreY);
        const rightOverlap = Math.min(effectOverlap, totalWidth - (coreX + coreW));
        const bottomOverlap = Math.min(effectOverlap, totalHeight - (coreY + coreH));
        const tileX = coreX - leftOverlap;
        const tileY = coreY - topOverlap;
        const tileW = coreW + leftOverlap + rightOverlap;
        const tileH = coreH + topOverlap + bottomOverlap;

        const tileOptions: ExportOptions = {
          ...options,
          format: 'image/png',
          quality: 1,
          overlays: undefined,
          scale: 1,
          width: tileW,
          height: tileH,
          tileInfo: {
            fullWidth: totalWidth,
            fullHeight: totalHeight,
            offsetX: tileX,
            offsetY: tileY,
            tileWidth: tileW,
            tileHeight: tileH
          }
        };

        const tileImg = this.renderRegion(sourceTexture, settings, tileOptions, tileW, tileH);
        throwIfCancelled(options.signal);
        stitchCtx.drawImage(tileImg, leftOverlap, topOverlap, coreW, coreH, coreX, coreY, coreW, coreH);
      }
    }

    if (options.overlays) {
      await ensureOverlayFonts(options.overlays);
      throwIfCancelled(options.signal);
      renderOverlays(stitchCtx, totalWidth, totalHeight, options.overlays);
    }

    const quality = options.quality ?? 0.92;
    throwIfCancelled(options.signal);
    return this.encode(stitchCanvas, options.format, quality);
  }

  private async encode(canvas: HTMLCanvasElement, format: ExportOptions["format"], quality: number) {
    try {
      // Large phone JPEG/PNG outputs can be encoded by the browser without
      // copying the entire RGBA image into a second WASM heap.
      if (navigator.maxTouchPoints > 0 && canvas.width * canvas.height > 3_000_000 && format !== "image/webp") {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, format, quality));
        if (!blob || blob.type !== format) throw new Error("Could not encode this image. Try a smaller scale.");
        return blob;
      }
      return await encodeCanvasWasm(canvas, format, quality);
    } finally { canvas.width = canvas.height = 1; }
  }

  public dispose() {
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
    this.canvas = null;
  }
}

function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Render cancelled", "AbortError");
}
