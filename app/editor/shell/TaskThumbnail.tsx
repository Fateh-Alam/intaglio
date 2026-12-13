"use client";

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { GradeGraph } from "../../types/document";
import type { EditorSettings } from "../../types/editor";
import { useEditorState } from "../hooks/useEditorState";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { loadRenderSource, type LinearSourceBuffer } from "../render/sourceTexture";

type Sample = {
  canvas: HTMLCanvasElement;
  settings: EditorSettings;
  graph: GradeGraph;
};

/** One small source and graph per open tool. Never capture or alter the live canvas. */
class ThumbnailQueue {
  private readonly waiting = new Set<Sample>();
  private source?: Promise<THREE.Texture>;
  private renderer?: THREE.WebGLRenderer;
  private engine?: IntaglioRenderer;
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

  private draw({ canvas, settings, graph }: Sample, sourceTexture: THREE.Texture) {
    const context = canvas.getContext("2d");
    if (!context) return;
    const image = sourceTexture.image as { width: number; height: number };
    const aspect = (image.width * settings.crop.width) / (image.height * settings.crop.height);
    const longEdge = 240;
    const width = Math.max(1, Math.round(longEdge * Math.min(1, aspect)));
    const height = Math.max(1, Math.round(longEdge * Math.min(1, 1 / aspect)));
    const renderer = this.renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
    const engine = this.engine ??= new IntaglioRenderer();
    if (renderer.domElement.width !== width || renderer.domElement.height !== height) renderer.setSize(width, height, false);
    const request = { renderer, sourceTexture, gradeGraph: graph, settings, target: null, width, height };
    canvas.width = width;
    canvas.height = height;
    engine.render(request);
    context.drawImage(renderer.domElement, 0, 0);
    if (!renderer.getContext().isContextLost()) canvas.dataset.ready = "true";
  }

  dispose() {
    this.disposed = true;
    this.waiting.clear();
    cancelAnimationFrame(this.frame);
    this.engine?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    void this.source?.then(source => source.dispose(), () => {});
  }
}

type Enqueue = (sample: Pick<Sample, "canvas" | "settings">) => () => void;
const QueueContext = createContext<Enqueue | null>(null);

export function TaskThumbnails({ children }: { children: ReactNode }) {
  const { imageSrc, rawSource, gradeGraph } = useEditorState();
  const queue = useRef<ThumbnailQueue | null>(null);
  const enqueue = useMemo<Enqueue | null>(() => {
    if (!imageSrc) return null;
    return sample => {
      queue.current ??= new ThumbnailQueue(imageSrc, rawSource);
      return queue.current.add({ ...sample, graph: gradeGraph });
    };
  }, [imageSrc, rawSource, gradeGraph]);
  useEffect(() => () => {
    queue.current?.dispose();
    queue.current = null;
  }, [imageSrc, rawSource]);
  return <QueueContext.Provider value={enqueue}>{children}</QueueContext.Provider>;
}

export function TaskThumbnail({ settings }: { settings: EditorSettings }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const enqueue = useContext(QueueContext);
  useEffect(() => {
    const canvas = ref.current;
    if (!enqueue || !canvas) return;
    // Opening the drawer temporarily clips the strip. Schedule all four
    // samples directly and coalesce rapid slider movements.
    let cancel: (() => void) | undefined;
    const timer = window.setTimeout(() => { cancel = enqueue({ canvas, settings }); }, 125);
    return () => {
      clearTimeout(timer);
      cancel?.();
      delete canvas.dataset.ready;
    };
  }, [enqueue, settings]);
  return <span className="sg-sample" aria-hidden><canvas ref={ref} /></span>;
}
