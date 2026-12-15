"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  IconMovie,
  IconSubtitles,
  IconDownload,
  IconBookmark,
  IconArrowDown,
  IconArrowUp,
  IconChevronRight,
  IconCopy,
  IconEye,
  IconEyeOff,
  IconLock,
  IconLockOpen,
  IconPlus,
  IconTrash,
  IconDice5,
  IconCheck,
  IconStack2,
} from "@tabler/icons-react";
import { Segmented, Switch } from "../../ui/Controls";
import { DevSlider } from "../../ui/DevSlider";
import { PERCENT } from "../../ui/sliderValues";
import { useEditorState } from "../hooks/useEditorState";
import { useShell } from "../shell/useShell";
import { WATERMARK_POSITIONS } from "../pageTypes";
import { STAMP_EVENT, TITLE_EDIT_EVENT, layerName } from "./TitleStage";
import {
  frameTone,
  resolveTitles,
  TITLE_CARDS,
  DEFAULT_LAYERS,
  type MatteRatio,
  type TitleLayer,
  type TitleDocument,
} from "./titleModel";
import { duplicate, hasInk, isSaying, restyle, makeSticker, makeText, moveLayer, stickers } from "./stickers";
import { gradedPhoto, Print, Specimen, Ink } from "./Proofs";
import { CaptionMeter, Lettering } from "./Lettering";
import { direct, posters } from "./director";
import { Subtitles } from "./SubtitlePanel";
import { stickerPNG } from "./stickerExport";
import { placeStamp } from "./placement";
import { saveFile } from "../../lib/platform";
import { readPreference } from "../../ui/storage";
import "./type.css";

const key = () => "text-" + crypto.randomUUID();
type Section = (typeof modes)[number];
const shelfKey = "silvergrain:sticker-sheet:1";
const modes = ["Designs", "Stickers", "Layers", "Frame", "Director", "Subtitles"] as const;

function Frame({ doc, change }: { doc: TitleDocument; change: (patch: Partial<TitleDocument>) => void }) {
  const { watermark, setWatermark } = useEditorState();
  const shell = useShell();
  const matte = doc.matte;
  const mark = (patch: Partial<typeof watermark>) => setWatermark((w) => ({ ...w, ...patch }));
  return (
    <div className="type-adjust">
      <h3>Cinema bars</h3>
      <Segmented
        label="Cinema bars"
        value={String(matte.ratio)}
        onChange={(id) => change({ matte: { ...matte, ratio: Number(id) as MatteRatio } })}
        options={[
          { id: "0", label: "None" },
          { id: "1.85", label: "1.85" },
          { id: "2", label: "2.00" },
          { id: "2.39", label: "2.39" },
        ]}
      />
      {matte.ratio > 0 && (
        <>
          <Ink
            label="Bar color"
            value={matte.color}
            onChange={(color) => change({ matte: { ...matte, color } })}
          />
          <DevSlider
            label="Bar opacity"
            min={0}
            max={1}
            defaultValue={1}
            value={matte.opacity}
            display={PERCENT}
            onChange={(opacity) => change({ matte: { ...matte, opacity } })}
          />
        </>
      )}
      <DevSlider
        label="Darken behind titles"
        value={doc.scrim}
        min={0}
        max={1}
        step={0.01}
        display={PERCENT}
        onChange={(scrim) => change({ scrim })}
      />
      <Switch
        label="Show safe areas"
        checked={shell.showSafeGuides}
        onChange={shell.setShowSafeGuides}
        hint="90% title safe and 93% action safe. Guides never export."
      />
      <h3>Watermark</h3>
      <Switch
        label="Add watermark"
        checked={watermark.enabled}
        onChange={(enabled) => mark({ enabled, text: watermark.text || "PROOF" })}
      />
      {watermark.enabled && (
        <>
          <input
            className="type-input"
            value={watermark.text}
            aria-label="Watermark text"
            onChange={(e) => mark({ text: e.target.value })}
            placeholder="© Your Name"
          />
          <Switch label="Repeat diagonally" checked={!!watermark.repeat} onChange={(repeat) => mark({ repeat })} />
          {!watermark.repeat && (
            <div className="type-positions">
              {WATERMARK_POSITIONS.map((pos) => (
                <button
                  key={pos.id}
                  aria-pressed={pos.id === watermark.position}
                  onClick={() => mark({ position: pos.id })}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          )}
          <Ink label="Mark color" value={watermark.color ?? "#ffffff"} onChange={(color) => mark({ color })} />
          <DevSlider
            label="Watermark opacity"
            value={watermark.opacity}
            min={0}
            max={1}
            defaultValue={0.62}
            display={PERCENT}
            onChange={(opacity) => mark({ opacity })}
          />
          <DevSlider
            label="Watermark size"
            value={watermark.size}
            min={0}
            max={1}
            defaultValue={0.32}
            display={PERCENT}
            onChange={(size) => mark({ size })}
          />
        </>
      )}
    </div>
  );
}

function Action({
  name,
  children,
  onClick,
  disabled,
}: {
  name: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button className="type-key" disabled={disabled} aria-label={name} title={name} onClick={onClick}>
      {children}
    </button>
  );
}

export function TitlesPanel() {
  const {
    textOverlay,
    setTextOverlay,
    handleFontUpload,
    documentAssets,
    imageInfo,
    imageSrc,
    histogram,
    settings,
  } = useEditorState();
  const { selectedTitleId, setSelectedTitleId } = useShell();
  const doc = useMemo(() => resolveTitles(textOverlay), [textOverlay]);
  const [section, setSection] = useState<Section>(() => (doc.layers.some(hasInk) ? "Layers" : "Designs"));
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState("All");
  const [saved, setSaved] = useState(() =>
    readPreference<TitleLayer[]>(
      shelfKey,
      [],
      (v): v is TitleLayer[] =>
        Array.isArray(v) &&
        v.every((l) => l && typeof l.text === "string" && l.overrides && typeof l.size === "number"),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [copy, setCopy] = useState<TitleLayer | null>(null);
  const [remix, setRemix] = useState(false);
  const font = copy?.overrides.font;
  const canPaste =
    copy &&
    (!font?.startsWith("custom:") ||
      documentAssets.some(
        (asset) => asset.kind === "font" && font === "custom:Intaglio-" + asset.sha256.slice(0, 12),
      ));
  const input = useRef<HTMLTextAreaElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const sample = histogram?.scopeSample;
  const aspect = imageInfo
    ? (imageInfo.width * settings.crop.width) / (imageInfo.height * settings.crop.height)
    : 0.8;
  const [initialPhoto, setInitialPhoto] = useState<HTMLCanvasElement>();
  const crop = settings.crop;
  useEffect(() => {
    if (sample || !imageSrc) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(320 * Math.min(aspect, 1)));
      c.height = Math.max(1, Math.round(320 * Math.min(1, 1 / aspect)));
      c.getContext("2d")?.drawImage(
        img,
        crop.x * img.width,
        crop.y * img.height,
        crop.width * img.width,
        crop.height * img.height,
        0,
        0,
        c.width,
        c.height,
      );
      setInitialPhoto(c);
    };
    img.src = imageSrc;
    return () => {
      img.onload = null;
    };
  }, [imageSrc, sample, aspect, crop]);
  const photo = useMemo(() => gradedPhoto(sample) ?? initialPhoto, [sample, initialPhoto]);
  const tone = useMemo(
    () => (sample ? frameTone(sample.pixels, sample.width, sample.height) : undefined),
    [sample],
  );
  // An explicitly chosen hidden layer stays editable. With no selection
  // (including after reopening), show the actual title or the topmost print.
  const selected =
    doc.layers.find((l) => l.id === selectedTitleId) ??
    doc.layers.find((l) => l.id === "title" && hasInk(l)) ??
    doc.layers.findLast(hasInk) ??
    doc.layers[0];
  const index = doc.layers.indexOf(selected);
  const change = (mutate: (prev: TitleDocument) => TitleDocument) =>
    setTextOverlay((prev) => ({ ...prev, titles: mutate(resolveTitles(prev)) }));
  const update = (id: string, delta: Partial<TitleLayer>) =>
    change((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...delta } : l)) }));
  const patch = (delta: Partial<TitleLayer>) => update(selected.id, delta);
  const show = (s: Section) => {
    setSection(s);
    setRemix(false);
    setExpanded(false);
    setError("");
    if (pane.current) pane.current.scrollTop = 0;
  };
  const choose = (id: string) => {
    setSelectedTitleId(id);
    show("Layers");
  };
  useEffect(() => {
    const select = (e: Event) => {
      setSelectedTitleId((e as CustomEvent<string>).detail);
      show("Layers");
    };
    window.addEventListener(TITLE_EDIT_EVENT, select);
    return () => window.removeEventListener(TITLE_EDIT_EVENT, select);
  }, [setSelectedTitleId]);

  const add = (l: TitleLayer, focus = false) => {
    change((d) => ({ ...d, layers: [...d.layers, l] }));
    choose(l.id);
    if (focus)
      requestAnimationFrame(() => {
        input.current?.focus();
        input.current?.select();
      });
  };
  const place = (layer: TitleLayer) => {
    const g = document.createElement("canvas").getContext("2d")!;
    add(
      placeStamp(layer, doc.layers, aspect, (v, font) => {
        g.font = font;
        return g.measureText(v).width;
      }),
    );
    window.dispatchEvent(new CustomEvent(STAMP_EVENT, { detail: layer.id }));
  };
  const canRemix = !!selected && !selected.locked && hasInk(selected) && !!selected.text.trim();
  const usingWords = canRemix && remix && section === "Stickers";
  const applySticker = (sticker: TitleLayer) => {
    if (!usingWords) return place(sticker);
    patch(restyle(selected, sticker));
    choose(selected.id);
    window.dispatchEvent(new CustomEvent(STAMP_EVENT, { detail: selected.id }));
  };
  const stamp = (i: number) => applySticker(makeSticker(stickers[i], key(), aspect));
  const surprise = () => stamp(crypto.getRandomValues(new Uint32Array(1))[0] % stickers.length);
  const keep = (items: TitleLayer[]) => {
    try {
      localStorage.setItem(shelfKey, JSON.stringify(items));
      setSaved(items);
      setError("");
      return true;
    } catch {
      setError("This device could not save another sticker. Try exporting a PNG.");
    }
  };
  const download = async () => {
    setSaving(true);
    setError("");
    try {
      const png = await stickerPNG(selected, aspect);
      const stem = selected.text.replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 44);
      await saveFile(png, (stem || "sticker") + ".png");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The sticker could not be saved.");
    } finally {
      setSaving(false);
    }
  };
  const upload = async (file: File) => {
    setError("");
    try {
      const family = await handleFontUpload(file);
      if (!family) return;
      setTextOverlay((current) => {
        const latest = resolveTitles(current);
        return {
          ...current,
          customFontEnabled: true,
          customFontName: family,
          titles: {
            ...latest,
            layers: latest.layers.map((l) =>
              l.id === selected.id
                ? { ...l, enabled: true, overrides: { ...l.overrides, font: `custom:${family}` as const } }
                : l,
            ),
          },
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The font could not be opened.");
    }
  };

  const sheet = (featured: boolean) => (
    <div className={"type-sheet" + (featured ? " featured" : "")}>
      {stickers.map((item, i) => {
        if (featured && i >= 3) return null;
        if (
          !featured &&
          filter !== "All" &&
          (filter === "Sayings"
            ? !isSaying(item)
            : filter === "Badges"
              ? item.cut === "none"
              : item.cut !== "none")
        )
          return null;
        const sticker = makeSticker(item, "sticker", aspect);
        return (
          <button
            key={item.name}
            title={item.name}
            aria-label={usingWords ? "Apply " + item.name + " style" : "Add " + item.name + " sticker"}
            onClick={() => stamp(i)}
          >
            <Specimen
              layer={usingWords ? restyle(selected, sticker) : sticker}
              aspect={usingWords ? aspect : 1}
              ratio={featured ? 1.07 : 1.28}
              padding={0.82}
            />
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="sg-type">
      <header>
        <h2>Text</h2>
        <button className="type-add" onClick={() => add(makeText(key()), true)}>
          <IconPlus size={17} stroke={2.6} />
          Add text
        </button>
      </header>
      <nav aria-label="Text workspace">
        {modes.map((s) => (
          <button key={s} aria-pressed={s === section} onClick={() => show(s)}>
            {s === "Director" ? (
              <>
                <IconMovie size={16} />
                Director’s mode
              </>
            ) : s === "Subtitles" ? (
              <>
                <IconSubtitles size={16} />
                Subtitles
              </>
            ) : (
              s
            )}
          </button>
        ))}
      </nav>
      <div className="type-scroll ui-scroll" ref={pane}>
        {section === "Designs" && (
          <>
            <div className="type-line">
              <h3>Sticker sheet</h3>
              <button className="type-link" onClick={() => show("Stickers")}>
                All {stickers.length}
                <IconChevronRight size={14} />
              </button>
            </div>
            {sheet(true)}
            <div className="type-line">
              <h3>Title cards</h3>
              <span>On your photo</span>
            </div>
            <div className="type-layouts">
              {TITLE_CARDS.map((card) => {
                const next = card.apply(doc, aspect, tone);
                return (
                  <button
                    key={card.id}
                    aria-label={"Apply " + card.name + ": " + card.description}
                    title={card.description}
                    onClick={() => {
                      change(() => next);
                      const first = next.layers.find(
                        (l) => hasInk(l) && !l.locked && DEFAULT_LAYERS.some((base) => base.id === l.id),
                      );
                      choose(first?.id ?? selected.id);
                    }}
                  >
                    <span>
                      <Print doc={next} photo={photo} aspect={aspect} />
                    </span>
                    {card.name}
                  </button>
                );
              })}
            </div>
            <p className="type-hint">
              Cards rearrange the original layers and keep your wording. Added stickers and locked layers stay in
              place.
            </p>
          </>
        )}
        {section === "Stickers" && (
          <>
            <div className="type-line">
              <h3>Sticker sheet</h3>
              <button className="type-link" onClick={surprise}>
                <IconDice5 size={16} />
                Surprise me
              </button>
            </div>
            <div className="type-tools">
              {["All", "Sayings", "Badges", "Lettering"].map((f) => (
                <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </div>
            {canRemix && (
              <Switch
                label="Use my words"
                checked={remix}
                onChange={setRemix}
                hint="Preview these styles with the current layer’s text. Pick one to restyle it in place."
              />
            )}
            {!!saved.length && filter === "All" && (
              <>
                <div className="type-line">
                  <h3>My stickers</h3>
                  <span>On this device</span>
                </div>
                <div className="type-sheet">
                  {saved.map((l) => (
                    <div key={l.id} className="type-saved">
                      <button
                        aria-label={usingWords ? "Apply saved style " + l.text : "Add saved " + l.text}
                        onClick={() => applySticker({ ...l, id: key(), locked: false, enabled: true })}
                      >
                        <Specimen
                          layer={usingWords ? restyle(selected, l) : l}
                          aspect={usingWords ? aspect : 1}
                          ratio={1.28}
                        />
                      </button>
                      <button
                        className="type-key"
                        aria-label={"Remove saved " + l.text}
                        onClick={() => keep(saved.filter((item) => item.id !== l.id))}
                      >
                        <IconTrash size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {sheet(false)}
          </>
        )}
        {section === "Director" && (
          <>
            <div className="type-line">
              <h3>Director’s mode</h3>
              <span>{posters.length} film posters</span>
            </div>
            <p className="type-hint">
              Pick a poster. Edit the cast, title, tagline, billing and release as separate layers.
            </p>
            <div className="type-layouts director">
              {posters.map((p) => {
                const next = direct(doc, p, aspect);
                return (
                  <button
                    key={p.name}
                    aria-label={"Apply " + p.name + " poster"}
                    onClick={() => {
                      change(() => next);
                      choose("title");
                    }}
                  >
                    <span>
                      <Print doc={next} photo={photo} aspect={aspect} />
                    </span>
                    {p.name}
                    <small>{p.genre}</small>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {section === "Subtitles" && (
          <Subtitles doc={doc} replace={(newDoc) => change(() => newDoc)} choose={choose} />
        )}
        {section === "Frame" && <Frame doc={doc} change={(delta) => change((d) => ({ ...d, ...delta }))} />}
        {section === "Layers" && selected && (
          <>
            <div className="type-line">
              <button className="type-stack" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                <IconStack2 size={18} />
                {layerName(selected)}
                <IconChevronRight size={14} style={{ transform: expanded ? "rotate(90deg)" : undefined }} />
              </button>
              <div className="type-actions">
                <Action
                  name={(selected.enabled ? "Hide " : "Show ") + layerName(selected)}
                  onClick={() => patch({ enabled: !selected.enabled })}
                >
                  {selected.enabled ? <IconEye size={16} /> : <IconEyeOff size={16} />}
                </Action>
                <Action
                  name={selected.locked ? "Unlock layer" : "Lock layer"}
                  onClick={() => patch({ locked: !selected.locked })}
                >
                  {selected.locked ? <IconLock size={16} /> : <IconLockOpen size={16} />}
                </Action>
                <Action name="Duplicate layer" onClick={() => add(duplicate(selected, key()))}>
                  <IconCopy size={16} />
                </Action>
                {!DEFAULT_LAYERS.some((l) => l.id === selected.id) && (
                  <Action
                    name="Delete text layer"
                    disabled={selected.locked}
                    onClick={() => {
                      const layers = doc.layers.filter((l) => l.id !== selected.id);
                      change((d) => ({ ...d, layers }));
                      choose(layers.filter(hasInk).at(-1)?.id ?? layers[0].id);
                    }}
                  >
                    <IconTrash size={16} />
                  </Action>
                )}
              </div>
            </div>
            <div className={"type-layers" + (expanded ? " expanded" : "")} aria-label="Text layers">
              {[...doc.layers].reverse().map((l) => (
                <button
                  key={l.id}
                  aria-pressed={l.id === selected.id}
                  data-hidden={!l.enabled || undefined}
                  title={layerName(l) + " · " + l.text}
                  onClick={() => choose(l.id)}
                  ref={(node) => {
                    if (node && !expanded && l.id === selected.id && node.parentElement) {
                      const parent = node.parentElement;
                      if (
                        node.offsetLeft < parent.scrollLeft ||
                        node.offsetLeft + node.offsetWidth > parent.scrollLeft + parent.clientWidth
                      )
                        parent.scrollLeft = node.offsetLeft - 8;
                    }
                  }}
                >
                  {l.locked ? <IconLock size={12} /> : !l.enabled ? <IconEyeOff size={12} /> : null}
                  <span>{l.enabled ? l.text.replaceAll("\n", " ") || layerName(l) : layerName(l)}</span>
                </button>
              ))}
            </div>
            {expanded && (
              <div className="type-line">
                <button
                  className="type-link"
                  disabled={selected.locked || index === doc.layers.length - 1}
                  onClick={() => change((d) => ({ ...d, layers: moveLayer(d.layers, selected.id, 1) }))}
                >
                  <IconArrowUp size={15} />
                  Bring forward
                </button>
                <button
                  className="type-link"
                  disabled={selected.locked || index === 0}
                  onClick={() => change((d) => ({ ...d, layers: moveLayer(d.layers, selected.id, -1) }))}
                >
                  <IconArrowDown size={15} />
                  Send backward
                </button>
              </div>
            )}
            {selected.locked ? (
              <p className="type-hint">Locked in place. Unlock to edit or duplicate to make another version.</p>
            ) : (
              <>
                <textarea
                  ref={input}
                  className="type-input"
                  aria-label={layerName(selected) === "Text" ? "Layer text" : layerName(selected) + " text"}
                  rows={selected.kind === "credits" ? 4 : 2}
                  value={selected.text}
                  onChange={(e) => patch({ text: e.target.value, enabled: true })}
                  placeholder="Write something…"
                />
                {["seal", "ticket", "aperture"].includes(selected.cut ?? "") && (
                  <label className="type-rim">
                    {selected.cut === "ticket" ? "Ticket line" : "Rim text"}
                    <input
                      className="type-input"
                      maxLength={48}
                      value={selected.rim ?? (selected.cut === "ticket" ? "ADMIT ONE" : "SILVERGRAIN")}
                      onChange={(e) => patch({ rim: e.target.value })}
                    />
                  </label>
                )}
                {selected.kind === "credits" && (
                  <p className="type-hint">Lowercase roles, CAPITAL names. Separate credits with two spaces.</p>
                )}
                {selected.kind === "caption" && <CaptionMeter layer={selected} aspect={aspect} />}
                {!selected.enabled && (
                  <button className="type-link" onClick={() => patch({ enabled: true })}>
                    Hidden · Show on photo
                  </button>
                )}

                <div className="type-line type-save">
                  <button className="type-link" disabled={saving} onClick={download}>
                    <IconDownload size={14} />
                    {saving ? "Preparing…" : "Sticker PNG"}
                  </button>
                  <button
                    className="type-link"
                    onClick={() => {
                      if (selected.overrides.font?.startsWith("custom:")) {
                        setError(
                          "Uploaded fonts travel with the project. Use Sticker PNG to keep this exact lettering outside it.",
                        );
                        return;
                      }
                      if (!keep([{ ...selected, id: key(), enabled: true, cues: [], selectedCue: 0 }, ...saved]))
                        return;
                      show("Stickers");
                      setFilter("All");
                    }}
                  >
                    <IconBookmark size={14} />
                    Save to sheet
                  </button>
                </div>
                {error && (
                  <p className="type-hint" role="alert">
                    {error}
                  </p>
                )}
                <Lettering
                  layer={selected}
                  change={(delta) => patch({ ...delta, enabled: true })}
                  aspect={aspect}
                  upload={upload}
                />
                <div className="type-line">
                  <button className="type-link" onClick={() => setCopy(selected)}>
                    {copy === selected && <IconCheck size={14} />}Copy style
                  </button>
                  <button
                    className="type-link"
                    disabled={!canPaste}
                    onClick={() => {
                      if (canPaste) patch(restyle(selected, copy));
                    }}
                  >
                    Paste style
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
