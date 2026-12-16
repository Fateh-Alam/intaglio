"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconArrowLeft, IconArrowRight, IconDownload, IconFileTypePdf, IconPrinter } from "@tabler/icons-react";
import { isDesktopApp, saveFile } from "../../lib/platform";
import { AfterHeading } from "./AfterHeading";
import { editionFilename, editionTitle, papers, preparePrint, type Design } from "./edition";
import { saveArtwork } from "./saveArtwork";
import { imposeZine, zinePages } from "./zineRenderer";
import { printZine, zinePdf } from "./zinePrint";
import "./editions.css";

type ZineProps = {
  design: Design;
  images: HTMLImageElement[];
  onPress: () => void;
};

const views = [[0], [1, 2], [3, 4], [5, 6], [7]];
const pageLabels = ["Front cover", "Pages 2 – 3", "Pages 4 – 5", "Pages 6 – 7", "Back cover"];

export function Zine({ design, images, onPress }: ZineProps) {
  const title = editionTitle(design.title);
  const stock = papers[design.paper] ?? papers[0];
  const [start, detail, light, shadow, proof, end] = images;
  const frames = useMemo(() => [start, detail, light, shadow, proof, end], [start, detail, light, shadow, proof, end]);
  const [page, setPage] = useState(0);
  const [flat, setFlat] = useState(false);
  const [book, setBook] = useState<{ pages: HTMLCanvasElement[]; sheet: HTMLCanvasElement }>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const preview = useRef<HTMLButtonElement>(null);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const direction = useRef(0);
  const swipe = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void preparePrint(frames, title).then(() => {
      if (!active) return;
      const pages = zinePages(frames, title, stock);
      setBook({ pages, sheet: imposeZine(pages) });
      setFailed(false);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [frames, title, stock]);

  const turn = useCallback((delta: number) => {
    direction.current = delta;
    if (flat) setFlat(false);
    else setPage(current => (current + delta + views.length) % views.length);
  }, [flat]);

  useEffect(() => {
    function arrows(e: KeyboardEvent) {
      if (flat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
          !preview.current?.closest("dialog")?.contains(e.target as Node) ||
          (e.target as Element)?.closest?.("input,textarea,select,[role=tab],[contenteditable]")) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        turn(e.key === "ArrowRight" ? 1 : -1);
      }
    }
    const dialog = preview.current?.closest("dialog");
    dialog?.addEventListener("keydown", arrows);
    return () => dialog?.removeEventListener("keydown", arrows);
  }, [turn, flat]);

  useLayoutEffect(() => {
    if (!book || !preview.current) return;
    const target = preview.current;
    const previous = Array.from(target.children);
    const next = flat ? [book.sheet] : views[page].map(index => book.pages[index]);
    target.replaceChildren(...next);
    if (!direction.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (previous.length === 2 && next.length === 2 && previous[0] !== next[0]) {
      return turnLeaf(target, previous, next, direction.current);
    }
    const animation = target.animate([
      { transform: `perspective(850px) rotateY(${direction.current * 27}deg) scale(.92)` },
      { transform: `perspective(850px) rotateY(${direction.current * -3}deg) scale(1.01)`, offset: .75 },
      {},
    ], { duration: 335, easing: "ease-out" });
    return () => animation.cancel();
  }, [book, flat, page]);

  async function save(kind: "png" | "pdf" | "print") {
    if (!book || failed || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const name = editionFilename(title) + "-Pocket-Zine-A4";
      if (kind === "png") await saveArtwork(book.sheet, name);
      if (kind === "pdf" && await saveFile(await zinePdf(book.sheet), name + ".pdf")) {
        setMessage("A4 PDF saved.");
      }
      if (kind === "print" && printFrame.current) printZine(printFrame.current, book.sheet);
    } catch {
      setMessage(kind === "print" ? "Couldn’t print. Save the PDF and print it from your device." : "Couldn’t save this sheet. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const disabled = failed || !book || saving;
  return <section className="ah-edition" aria-label="Pocket Zine">
    <div className="ah-worktop">
      <span className="ah-folio">{title} · 8 pages</span>
      {!book && !failed && <p role="status">Folding pages…</p>}
      {failed && <p role="alert">Couldn’t prepare the pages. Reopen Pocket Zine to try again.</p>}
      <button type="button" ref={preview} hidden={!book || failed}
        aria-label={flat ? "Refold the book" : pageLabels[page] + ". Next spread"}
        className={`ah-book ${flat ? "is-flat" : views[page].length === 2 ? "is-spread" : ""}`}
        onPointerDown={event => { swipe.current = event.clientX; }}
        onPointerCancel={() => { swipe.current = null; }}
        onClick={event => {
          turn(event.detail && swipe.current !== null && event.clientX - swipe.current > 28 ? -1 : 1);
          swipe.current = null;
        }}
      />
      <p className="ah-object-hint">{flat ? "One cut · Four creases · Eight pages" : "Tap to turn the page"}</p>
    </div>
    <div className="ah-edition-panel">
      <div>
        <AfterHeading name="Pocket Zine" />
        <p>Eight pages from one photograph. Flip through your edit, then unfold it onto one sheet of A4.</p>
      </div>
      <div className="ah-switch" role="group" aria-label="Zine view">
        <button type="button" aria-pressed={!flat} onClick={() => { direction.current = -1; setFlat(false); }}>Book</button>
        <button type="button" aria-pressed={flat} onClick={() => { direction.current = 1; setFlat(true); }}>Print layout</button>
      </div>
      {!flat && <div className="ah-paging">
        <button type="button" aria-label="Previous spread" onClick={() => turn(-1)}><IconArrowLeft size={17} /></button>
        <span aria-live="polite">{pageLabels[page]}</span>
        <button type="button" aria-label="Next spread" onClick={() => turn(1)}><IconArrowRight size={17} /></button>
      </div>}
      <p className="ah-fold-help">Fold the long edges together and crease. Fold across into quarters, open the sheet and cut the dashed centre line. Fold lengthwise again, push the ends together and wrap the pages around the cover.</p>
      <div className="ah-edition-actions">
        {message && <p role="status">{message}</p>}
        <div className="ah-pair ah-equal">
          {!isDesktopApp() && <button type="button" disabled={disabled} onClick={() => save("print")}>
            <IconPrinter size={16} /> Print A4 sheet
          </button>}
          <button type="button" disabled={disabled} onClick={() => save("pdf")}>
            <IconFileTypePdf size={17} /> Save PDF
          </button>
        </div>
        <button type="button" className="ah-ink" disabled={disabled} onClick={() => save("png")}>
          <IconDownload size={16} /> {saving ? "Preparing…" : "Save fold-out"}
        </button>
        <button type="button" className="ah-to-next" onClick={onPress}><IconArrowLeft size={15} /> Recipe Press</button>
      </div>
    </div>
    <iframe ref={printFrame} className="ah-print-frame" title="A4 zine for printing" tabIndex={-1} aria-hidden="true" />
  </section>;
}

// Hinge one leaf on the spine between spreads. Two half-turns avoid mirroring
// the page on WebKit. A rapid second tap retires the old leaves immediately.
function turnLeaf(target: HTMLElement, old: Element[], next: HTMLElement[], direction: number) {
  const forward = direction > 0;
  const incoming = next[forward ? 0 : 1];
  const outgoing = old[forward ? 1 : 0];
  incoming.classList.add("ah-turning");
  for (const page of old) {
    page.classList.add("ah-previous");
    target.append(page);
  }
  const timing = { duration: 440, easing: "cubic-bezier(.45,.18,.44,.92)" };
  const face = (angle: number, offset: number) => ({
    transform: `perspective(900px) rotateY(${angle}deg)`,
    filter: `brightness(${angle ? .74 : 1})`,
    offset,
  });
  const away = outgoing.animate([face(0, 0), face(-90 * direction, .5), face(-90 * direction, 1)], timing);
  const toward = incoming.animate([face(90 * direction, 0), face(90 * direction, .5), face(0, 1)], timing);
  function settle() {
    for (const page of old) {
      if (page.classList.contains("ah-previous")) page.remove();
      page.classList.remove("ah-previous");
    }
    incoming.classList.remove("ah-turning");
  }
  toward.onfinish = settle;
  return () => {
    toward.onfinish = null;
    away.cancel();
    toward.cancel();
    settle();
  };
}
