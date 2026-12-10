"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { COLOPHON, COLOPHON_EVENT, openColophon } from "../lib/colophon";
import { SilvergrainMark, SilvergrainWordmark } from "./brand/SilvergrainMark";

const TAP_WINDOW_MS = 2500;
const REQUIRED_TAPS = 5;

interface ColophonCardProps {
  compact?: boolean;
  titleId?: string;
  onClose?: () => void;
}

export function ColophonCard({ compact = false, titleId, onClose }: ColophonCardProps) {
  return (
    <div className={compact ? "px-5 py-6 text-left" : "px-7 py-8 text-left sm:px-9 sm:py-10"}>
      <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-white/40">
        Colophon
      </p>
      <h2
        id={titleId}
        className={`type-display mt-3 text-white ${compact ? "text-[30px] leading-[1.08]" : "text-[38px] leading-[1.05] sm:text-[44px]"}`}
      >
        <SilvergrainWordmark />
      </h2>
      <p className={`mt-5 text-white/70 ${compact ? "text-[13.5px] leading-[1.68]" : "text-[15px] leading-[1.72]"}`}>
        {COLOPHON.description}
      </p>
      <p className="mt-6 border-t border-white/[0.08] pt-5 text-sm text-white/70">
        Set in {COLOPHON.typography}.
      </p>
      <div className="mt-6 flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.22em] text-white/35">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="ui-focus rounded px-2 py-1 text-white/45 transition-colors hover:text-white"
          >
            Close [Esc]
          </button>
        )}
      </div>
    </div>
  );
}

/** Visually identical footer mark; five rapid taps open the colophon on touch devices. */
export function ColophonFooterMark({ size = 18 }: { size?: number }) {
  const tapsRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });

  const handleClick = () => {
    const now = Date.now();
    const withinWindow = now - tapsRef.current.lastAt <= TAP_WINDOW_MS;
    const nextCount = withinWindow ? tapsRef.current.count + 1 : 1;
    tapsRef.current = { count: nextCount, lastAt: now };
    if (nextCount >= REQUIRED_TAPS) {
      tapsRef.current = { count: 0, lastAt: 0 };
      openColophon();
    }
  };

  return (
    <span onClick={handleClick} className="inline-flex select-none">
      <SilvergrainMark size={size} />
    </span>
  );
}

export function ColophonNote() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const open = () => setIsOpen(true);
    window.addEventListener(COLOPHON_EVENT, open);
    return () => window.removeEventListener(COLOPHON_EVENT, open);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="etch-colophon-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setIsOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="w-full max-w-[490px] rounded-sm border border-[var(--ui-line-strong)] bg-[var(--brand-graphite)] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)]"
            onClick={(event) => event.stopPropagation()}
          >
            <ColophonCard titleId="etch-colophon-title" onClose={() => setIsOpen(false)} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
