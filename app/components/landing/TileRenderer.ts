import * as THREE from "three";
import { DEFAULT_SETTINGS } from "../../editor/pageTypes";
import { IntaglioRenderer } from "../../editor/render/IntaglioRenderer";
import { markPhotoTexture } from "../../editor/render/sourceTexture";
import type { EditorSettings } from "../../types/editor";

const PHOTO = "/demo.jpg";
const THUMB_W = 176;
const THUMB_H = 220;

/** One small WebGL context renders every tile in turn, yielding between renders. */
export class TileRenderer {
  constructor(private readonly width = THUMB_W, private readonly height = THUMB_H) {}
  private renderer: THREE.WebGLRenderer | null = null;
  private engine: IntaglioRenderer | null = null;
  private texture: Promise<THREE.Texture> | null = null;
  private readonly canvas = document.createElement("canvas");
  private queue: Array<{ settings: Partial<EditorSettings>; resolve: (url: string | null) => void }> = [];
  private running = false;
  private unavailable = false;
  disposed = false;

  render(settings: Partial<EditorSettings>): Promise<string | null> {
    if (this.disposed || this.unavailable) return Promise.resolve(null);
    return new Promise((resolve) => { this.queue.push({ settings, resolve }); void this.pump(); });
  }

  private load(): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        // A small proxy keeps every tile fast.
        const proxy = document.createElement("canvas");
        proxy.width = 640; proxy.height = 800;
        proxy.getContext("2d")!.drawImage(image, 0, 0, proxy.width, proxy.height);
        const texture = markPhotoTexture(new THREE.Texture(proxy));
        texture.needsUpdate = true;
        resolve(texture);
      };
      image.onerror = reject;
      image.src = PHOTO;
    });
  }

  private async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length && !this.disposed) {
        const job = this.queue.shift()!;
        try {
          if (this.unavailable) { job.resolve(null); continue; }
          if (!this.renderer) {
            this.canvas.width = this.width; this.canvas.height = this.height;
            // Check once per sheet. Without WebGL, keep every lesson available
            // without trying to initialise a context for each thumbnail.
            const options: WebGLContextAttributes = { antialias: false, alpha: false, preserveDrawingBuffer: true };
            const context = this.canvas.getContext("webgl2", options);
            if (!context || !(context instanceof WebGL2RenderingContext)) { this.unavailable = true; job.resolve(null); continue; }
            this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, context, antialias: false, alpha: false, preserveDrawingBuffer: true });
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
            this.renderer.setSize(this.width, this.height, false);
            this.engine = new IntaglioRenderer();
          }
          this.texture ??= this.load();
          const texture = await this.texture;
          if (this.disposed) { job.resolve(null); continue; }
          this.engine!.render({ renderer: this.renderer, sourceTexture: texture, settings: { ...DEFAULT_SETTINGS, ...job.settings } as EditorSettings, target: null, width: this.width, height: this.height });
          job.resolve(this.canvas.toDataURL("image/jpeg", 0.84));
        } catch { job.resolve(null); }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } finally { this.running = false; }
  }

  dispose() {
    this.disposed = true;
    this.queue.forEach((job) => job.resolve(null));
    this.queue = [];
    void this.texture?.then((texture) => texture.dispose()).catch(() => {});
    this.engine?.dispose();
    this.renderer?.dispose();
    // Each popup owns its off-screen canvas. Retire this context promptly so
    // repeated comparisons cannot evict the visible landing-page renderer.
    this.renderer?.forceContextLoss();
  }
}
