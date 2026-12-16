"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { mountBox } from "./boxRenderer";
import { preparePrint, type Design } from "./edition";
import "./box.css";

export type { Design } from "./edition";
export type BoxHandle = Pick<ReturnType<typeof mountBox>, "turn" | "art">;

interface BoxProps {
  image: HTMLImageElement;
  look: string;
  design: Design;
  compact?: boolean;
  ref?: Ref<BoxHandle | null>;
}

export function Box({ image, design, look, compact = false, ref }: BoxProps) {
  const host = useRef<HTMLDivElement>(null);
  const model = useRef<ReturnType<typeof mountBox> | null>(null);
  const [failed, setFailed] = useState(false);
  const { title, paper, variant } = design;

  useEffect(() => {
    const element = host.current!;
    const instance = mountBox(element, compact);
    model.current = instance;
    return () => {
      model.current = null;
      instance.destroy();
    };
  }, [compact]);

  useImperativeHandle(ref, () => ({
    turn: () => model.current?.turn(),
    art: () => {
      const target = model.current;
      if (!target || failed) throw new Error("Artwork unavailable");
      // Export the newest edit even when the last keystroke arrived this frame.
      target.update({ design: { title, paper, variant }, image, look });
      return target.art();
    },
  }), [failed, title, paper, variant, image, look]);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    void preparePrint([image], title).then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        try {
          model.current?.update({ design: { title, paper, variant }, image, look });
          setFailed(false);
        } catch {
          setFailed(true);
        }
      });
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [title, paper, variant, image, look, compact]);

  return <>
    <div ref={host} className="sg-bx-host" hidden={failed} data-compact={compact || undefined} />
    {failed && <span role="alert">This box could not be drawn.</span>}
  </>;
}
