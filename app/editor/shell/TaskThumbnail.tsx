"use client";

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { GradeGraph } from "../../types/document";
import type { EditorSettings } from "../../types/editor";
import { FeedbackContext } from "../../ui/Interface";
import { useEditorState } from "../hooks/useEditorState";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { loadRenderSource, type LinearSourceBuffer } from "../render/sourceTexture";

type Sample = {
  canvas: HTMLCanvasElement;
  settings: EditorSettings;
  graph: GradeGraph;
  plateId?: string;
};

/** One small source and graph per open tool. Never capture or alter the live canvas. */
class ThumbnailQueue {
  private readonly waiting = new Set<Sample>();
  private source?: Promise<THREE.Texture>;
  private renderer?: THREE.WebGLRenderer;
  private engine?: IntaglioRenderer;
  private coverage?: THREE.WebGLRenderTarget;
  private frame = 0;
  private disposed = false;
  private unavailable = false;

  constructor(private url: string, private raw: LinearSourceBuffer | null) {}

  private async load() {
    const texture = await loadRenderSource(this.url, this.raw, 1024);
    if (!this.raw && !this.disposed) {
      const image = texture.image as HTMLImageElement | HTMLCanvasElement;
      const scale = 1024 / Math.max(image.width, image.height);
      if (scale < 1) {
        const proxy = document.createElement("canvas");
        proxy.width = Math.max(1, Math.round(image.width * scale));
        proxy.height = Math.max(1, Math.round(image.height * scale));
        const context = proxy.getContext("2d");
        if (!context) { texture.dispose(); throw new Error("Preview unavailable"); }
        context.drawImage(image, 0, 0, proxy.width, proxy.height);
        texture.image = proxy;
      }
    }
    return texture;
  }

  add(sample: Sample) {
    this.waiting.add(sample);
    if (!this.frame) this.frame = requestAnimationFrame(this.next);
    return () => { this.waiting.delete(sample); };
  }

  private next = async () => {
    const item = this.waiting.values().next().value;
    if (item) {
      try {
        if (!this.unavailable) {
          const source = await (this.source ??= this.load());
          if (this.waiting.has(item)) this.draw(item, source);
        }
      } catch {
        // A missing GPU context must leave the picker and its text usable.
        this.unavailable = !this.renderer || this.renderer.getContext().isContextLost();
      }
      this.waiting.delete(item);
    }
    this.frame = this.waiting.size ? requestAnimationFrame(this.next) : 0;
  };

  private draw({ canvas, settings, graph, plateId }: Sample, sourceTexture: THREE.Texture) {
    const context = canvas.getContext("2d");
    if (!context) return;
    const image = sourceTexture.image as { width: number; height: number };
    const aspect = (image.width * settings.crop.width) / (image.height * settings.crop.height);
    const longEdge = plateId ? 112 : 240;
    const width = Math.max(1, Math.round(longEdge * Math.min(1, aspect)));
    const height = Math.max(1, Math.round(longEdge * Math.min(1, 1 / aspect)));
    const renderer = this.renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
    const engine = this.engine ??= new IntaglioRenderer();
    if (renderer.domElement.width !== width || renderer.domElement.height !== height) renderer.setSize(width, height, false);
    const request = { renderer, sourceTexture, gradeGraph: graph, settings, target: null, width, height };
    canvas.width = width;
    canvas.height = height;
    if (plateId) {
      // MaskBlendPass writes the actual composite coverage in alpha. Read the
      // plate before opacity, downstream effects, overlays and display tint.
      if (!graph.nodes.some(node => node.kind === "plate-composite" && node.enabled && node.opacity > 0)) return;
      const target = this.coverage ??= new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
      target.setSize(width, height);
      engine.render({ ...request, settings: { ...settings, creativeEffects: [], secondExposure: null }, maskOverlay: { plateId, target } });
      const pixels = new Uint8Array(width * height * 4);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      const matte = context.createImageData(width, height);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const offset = (y * width + x) * 4;
          const alpha = pixels[((height - y - 1) * width + x) * 4 + 3];
          matte.data[offset] = matte.data[offset + 1] = matte.data[offset + 2] = alpha;
          matte.data[offset + 3] = 255;
        }
      }
      context.putImageData(matte, 0, 0);
    } else {
      engine.render(request);
      context.drawImage(renderer.domElement, 0, 0);
    }
    if (!renderer.getContext().isContextLost()) canvas.dataset.ready = "true";
  }

  dispose() {
    this.disposed = true;
    this.waiting.clear();
    cancelAnimationFrame(this.frame);
    this.coverage?.dispose();
    this.engine?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    void this.source?.then(source => source.dispose(), () => {});
  }
}

type Enqueue = (sample: Pick<Sample, "canvas" | "settings" | "plateId">) => () => void;
const QueueContext = createContext<Enqueue | null>(null);

export function TaskThumbnails({ children, bothInterfaces = false }: { children: ReactNode; bothInterfaces?: boolean }) {
  const enabled = useContext(FeedbackContext) || bothInterfaces;
  const { imageSrc, rawSource, gradeGraph } = useEditorState();
  const queue = useRef<ThumbnailQueue | null>(null);
  const enqueue = useMemo<Enqueue | null>(() => {
    if (!enabled || !imageSrc) return null;
    return sample => {
      queue.current ??= new ThumbnailQueue(imageSrc, rawSource);
      return queue.current.add({ ...sample, graph: gradeGraph });
    };
  }, [enabled, imageSrc, rawSource, gradeGraph]);
  useEffect(() => () => {
    queue.current?.dispose();
    queue.current = null;
  }, [enabled, imageSrc, rawSource]);
  return <QueueContext.Provider value={enqueue}>{children}</QueueContext.Provider>;
}

export function TaskThumbnail({ settings, plateId, fallback, eager = false }: {
  settings: EditorSettings; plateId?: string; fallback?: ReactNode; eager?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const enqueue = useContext(QueueContext);
  useEffect(() => {
    const canvas = ref.current;
    if (!enqueue || !canvas) return;
    let cancel: (() => void) | undefined;
    let timer: number | undefined;
    const schedule = (visible: boolean) => {
      clearTimeout(timer);
      cancel?.();
      if (visible && !canvas.dataset.ready) {
        timer = window.setTimeout(() => { cancel = enqueue({ canvas, settings, plateId }); }, 125);
      }
    };
    // Only the expanded style strip mounts its four small samples. Its drawer
    // animates through a clipped region while opening. Queue these directly.
    const observer = eager ? null : new IntersectionObserver(([entry]) => schedule(entry.isIntersecting));
    if (observer) observer.observe(canvas);
    else schedule(true);
    return () => {
      clearTimeout(timer);
      observer?.disconnect();
      cancel?.();
      delete canvas.dataset.ready;
    };
  }, [enqueue, settings, plateId, eager]);
  return <span className="sg-sample" data-coverage={Boolean(plateId)} aria-hidden>
    <canvas ref={ref} />
    {fallback}
  </span>;
}
