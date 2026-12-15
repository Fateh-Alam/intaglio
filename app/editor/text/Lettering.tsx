"use client";
import React, { useContext, useEffect, useRef, useState } from "react";
import { IconAlignCenter, IconAlignLeft, IconAlignRight, IconUpload } from "@tabler/icons-react";
import { useEditorState } from "../hooks/useEditorState";
import { DevSlider } from "../../ui/DevSlider";
import { ANGLE, PERCENT } from "../../ui/sliderValues";
import { Switch, Segmented } from "../../ui/Controls";
import { FeedbackContext } from "../../ui/Interface";
import { darkInk, Ink, Specimen } from "./Proofs";
import { cuts, finishes, isBadge, makeSticker, stickers } from "./stickers";
import { captionReport, familyFor, layoutLayer, loadTitleFonts, weights } from "./titleEngine";
import {
  DEFAULT_TITLES,
  findLook,
  looksFor,
  resolveStyle,
  type Cut,
  type Finish,
  type FontKey,
  type LayerOverrides,
  type TitleLayer,
} from "./titleModel";

type Change = (patch: Partial<TitleLayer>) => void;
const fonts: [FontKey, string][] = [
  ["firebird", "Firebird"],
  ["book", "Newsreader"],
  ["sans", "Inter"],
  ["display", "Playfair Display"],
  ["condensed", "Bebas Neue"],
  ["serif", "Instrument Serif"],
  ["mono", "Geist Mono"],
  ["plex", "IBM Plex Mono"],
];
const tools = ["Type", "Ink", "Shape", "Place", "Looks"] as const;
const swatches = ["#fff1d4", "#191b26", "#ff5725", "#ff4678", "#ffe150", "#c6fa75", "#aab6ff", "#ffffff"];
const ranges = [0, 0.5, 1];
const reference = makeSticker(stickers[0], "specimen");

export function CaptionMeter({ layer, aspect }: { layer: TitleLayer; aspect: number }) {
  const [report, setReport] = useState<ReturnType<typeof captionReport>>();
  useEffect(() => {
    let cancelled = false;
    const doc = { ...DEFAULT_TITLES, layers: [{ ...layer, enabled: true }] };
    void loadTitleFonts(doc).then(() => {
      const g = document.createElement("canvas").getContext("2d");
      if (!cancelled && g)
        setReport(
          captionReport(
            layoutLayer(layer, 1000, 1000 / aspect, (t, f) => {
              g.font = f;
              return g.measureText(t).width;
            }),
          ),
        );
    });
    return () => {
      cancelled = true;
    };
  }, [layer, aspect]);
  return (
    report && (
      <p role="status" className="type-hint" data-warn={!report.ok || undefined}>
        {report.longest}/42 per line · {report.lines}/2 lines
        {!report.ok && " · Try a shorter caption or wider lines."}
      </p>
    )
  );
}

export function Lettering({
  layer: l,
  change,
  aspect,
  upload,
}: {
  layer: TitleLayer;
  change: Change;
  aspect: number;
  upload: (file: File) => void;
}) {
  const { histogram, documentAssets } = useEditorState();
  const feedback = useContext(FeedbackContext);
  const [tool, setTool] = useState<(typeof tools)[number]>("Type");
  const style = resolveStyle(l);
  const look = findLook(l.look, l.kind);
  const badge = isBadge(l);
  const [minWeight, maxWeight] = weights(style.font);
  const override = (delta: LayerOverrides) => change({ overrides: { ...l.overrides, ...delta } });
  const drag = useRef<{ x: number; y: number; tracking: number; bend: number; last: number } | null>(null);
  const choices: [FontKey, string][] = [...fonts];
  for (const asset of documentAssets)
    if (asset.kind === "font")
      choices.push([
        ("custom:Intaglio-" + asset.sha256.slice(0, 12)) as FontKey,
        asset.originalName ?? "Uploaded font",
      ]);
  const setCut = (cut: Cut) => {
    const nextBadge = cut !== "none";
    change({
      cut,
      size: badge === nextBadge ? l.size : nextBadge ? 0.29 : 0.095,
      paper: l.paper ?? "#ff612d",
      border: l.border ?? 0.033,
    });
  };
  const place = (u: number, v: number) => {
    const g = document.createElement("canvas").getContext("2d")!;
    const { bounds } = layoutLayer(l, 1000, 1000 / aspect, (s, f) => {
      g.font = f;
      return g.measureText(s).width;
    });
    const x = Math.min(0.5, 0.06 + (bounds.x1 - bounds.x0) / 2),
      y = Math.min(0.5, 0.06 + (bounds.y1 - bounds.y0) / 2);
    change({ x: x + u * (1 - 2 * x), y: y + v * (1 - 2 * y) });
  };
  const maxSize = badge ? 1 : 0.6;

  return (
    <>
      <div
        className="type-proof"
        data-light={darkInk(badge ? (l.paper ?? "#ff612d") : style.color) || undefined}
        title="Drag sideways for spacing and vertically to bend"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, tracking: style.tracking, bend: style.bend, last: 0 };
          feedback?.prepare();
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const dx = e.clientX - d.x,
            dy = d.y - e.clientY;
          const stop = Math.round(dx / 20);
          if (stop !== d.last) {
            feedback?.play("tick");
            d.last = stop;
          }
          const bend = Math.max(-1, Math.min(1, d.bend + dy / 100));
          override({
            tracking: Math.max(-0.09, Math.min(0.6, d.tracking + dx / 500)),
            bend: Math.abs(bend) < 0.035 ? 0 : bend,
          });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <Specimen layer={l} aspect={aspect} ratio={3.48} />
        <div>
          <span>↔ Spacing</span>
          <span>↕ Bend</span>
        </div>
      </div>
      <div className="type-tools" role="group" aria-label="Layer controls">
        {tools.map((t) => (
          <button key={t} aria-pressed={tool === t} onClick={() => setTool(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="type-adjust">
        {tool === "Type" && (
          <>
            <div className="type-line">
              <h3>Typeface</h3>
              <label className="type-link">
                <IconUpload size={14} /> Add font
                <input
                  className="sr-only"
                  type="file"
                  aria-label="Upload font"
                  accept=".woff2,.ttf,.otf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) upload(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="type-fonts">
              {choices.map(([font, name]) => (
                <button
                  key={font}
                  aria-pressed={style.font === font}
                  aria-label={name}
                  onClick={() =>
                    override({
                      font,
                      weight: Math.max(weights(font)[0], Math.min(weights(font)[1], style.weight)),
                      ...(font === "firebird" && style.font !== "firebird"
                        ? { tracking: 0.06, leading: 1.06 }
                        : {}),
                    })
                  }
                >
                  {font === "firebird" ? (
                    <Specimen
                      layer={{
                        ...reference,
                        text: "FIREBIRD",
                        overrides: {
                          ...reference.overrides,
                          finish: "solid",
                          color: style.font === font ? "#fff1d4" : "#ff5725",
                        },
                      }}
                      ratio={5}
                    />
                  ) : (
                    <span style={{ fontFamily: familyFor(font) }}>{name}</span>
                  )}
                </button>
              ))}
            </div>
            <div className="type-format">
              {l.kind !== "credits" && style.font !== "firebird" && (
                <Segmented
                  label="Case"
                  value={style.textCase}
                  onChange={(textCase) => override({ textCase })}
                  options={[
                    { id: "none", label: "Aa", hint: "As typed" },
                    { id: "upper", label: "AA", hint: "Uppercase" },
                    { id: "lower", label: "aa", hint: "Lowercase" },
                    { id: "title", label: "Ab", hint: "Title case" },
                  ]}
                />
              )}
              <Segmented
                label="Alignment"
                value={l.align}
                onChange={(align) => change({ align })}
                options={[
                  { id: "left", label: <IconAlignLeft aria-label="Align left" size={15} />, hint: "Align left" },
                  {
                    id: "center",
                    label: <IconAlignCenter aria-label="Align center" size={15} />,
                    hint: "Align center",
                  },
                  {
                    id: "right",
                    label: <IconAlignRight aria-label="Align right" size={15} />,
                    hint: "Align right",
                  },
                ]}
              />
            </div>
            {style.font !== "firebird" && (
              <Switch label="Italic" checked={style.italic} onChange={(italic) => override({ italic })} />
            )}
            <DevSlider
              label="Size"
              value={l.size}
              min={0.008}
              max={maxSize}
              step={0.001}
              defaultValue={badge ? 0.3 : 0.075}
              display={PERCENT}
              onChange={(size) => change({ size })}
            />
            {maxWeight > minWeight && (
              <DevSlider
                label="Weight"
                value={Math.min(maxWeight, Math.max(minWeight, style.weight))}
                min={minWeight}
                max={maxWeight}
                step={100}
                defaultValue={minWeight}
                display={{ digits: 0 }}
                onChange={(weight) => override({ weight })}
              />
            )}
            <DevSlider
              label="Tracking"
              value={style.tracking}
              min={-0.09}
              max={0.6}
              step={0.005}
              display={{ scale: 1000 }}
              defaultValue={look.tracking}
              onChange={(tracking) => override({ tracking })}
            />
            <DevSlider
              label="Leading"
              value={style.leading}
              min={0.6}
              max={2}
              step={0.01}
              defaultValue={look.leading}
              display={{ digits: 2 }}
              onChange={(leading) => override({ leading })}
            />
            {!badge && l.kind !== "credits" && (
              <Switch
                label="Fit each line"
                hint="Keep your line breaks and shrink long lines to fit the width"
                checked={!!l.fit}
                onChange={(fit) => change({ fit })}
              />
            )}
            {!badge && (
              <DevSlider
                label="Wrap width"
                value={l.maxWidth}
                min={0.08}
                max={1}
                step={0.01}
                defaultValue={0.86}
                display={PERCENT}
                onChange={(maxWidth) => change({ maxWidth })}
              />
            )}
            <Ink label="Color" value={style.color} onChange={(color) => override({ color })} />
          </>
        )}
        {tool === "Ink" && (
          <>
            <h3>Print finish</h3>
            <div className="type-finishes">
              {Object.entries(finishes).map(([id, name]) => (
                <button
                  key={id}
                  aria-pressed={id === style.finish}
                  onClick={() => override({ finish: id as Finish })}
                >
                  <Specimen
                    ratio={2.1}
                    layer={{
                      ...reference,
                      text: "Aa",
                      overrides: {
                        font: "sans",
                        weight: 900,
                        textCase: "none",
                        tracking: -0.06,
                        color: "#ff7954",
                        secondary: "#893cfa",
                        edge: "#fff1d4",
                        finish: id as Finish,
                        shadow: 0,
                      },
                    }}
                  />
                  {name}
                </button>
              ))}
            </div>
            <Ink label="Letter ink" value={style.color} onChange={(color) => override({ color })} />
            <div className="type-palette">
              {swatches.map((color) => (
                <button
                  key={color}
                  className="type-dot"
                  aria-label={"Use " + color}
                  style={{ backgroundColor: color }}
                  onClick={() => override({ color })}
                />
              ))}
            </div>
            {histogram?.palette.length ? (
              <div className="type-palette">
                <span>From photo</span>
                {histogram.palette.map((color, i) => (
                  <button
                    key={i}
                    className="type-dot"
                    title={color}
                    aria-label={"Sample " + color}
                    style={{ backgroundColor: color }}
                    onClick={() => override({ color })}
                  />
                ))}
              </div>
            ) : null}
            {badge && <Ink label="Paper" value={l.paper ?? "#ff612d"} onChange={(paper) => change({ paper })} />}
            {l.kind === "credits" && (
              <Ink label="Roles" value={style.accent} onChange={(accent) => override({ accent })} />
            )}
            {style.finish !== "solid" && style.finish !== "hollow" && (
              <Ink label="Second ink" value={style.secondary} onChange={(secondary) => override({ secondary })} />
            )}
            {(badge || ["vinyl", "lift", "echo", "firebird", "glitch"].includes(style.finish)) && (
              <Ink label="Edge" value={style.edge} onChange={(edge) => override({ edge })} />
            )}
            {["vinyl", "lift", "echo", "firebird", "glitch"].includes(style.finish) && (
              <DevSlider
                label="Depth"
                value={style.depth}
                min={0}
                max={0.36}
                defaultValue={0.09}
                display={PERCENT}
                onChange={(depth) => override({ depth })}
              />
            )}
            <DevSlider
              label="Opacity"
              value={l.opacity}
              min={0}
              max={1}
              defaultValue={1}
              display={PERCENT}
              onChange={(opacity) => change({ opacity })}
            />
            {(["shadow", "glow", "outline", "plate"] as const).map((key, i) => {
              const colorKey = (key + "Color") as "shadowColor" | "glowColor" | "outlineColor" | "plateColor";
              const label = ["Shadow", "Glow", "Outline", "Caption box"][i];
              return (
                <React.Fragment key={key}>
                  <DevSlider
                    label={label}
                    value={style[key]}
                    min={0}
                    max={key === "outline" ? 0.16 : 1}
                    defaultValue={look[key]}
                    display={PERCENT}
                    onChange={(v) => override({ [key]: v })}
                  />
                  {style[key] > 0 && !(key === "outline" && style.finish === "hollow") && (
                    <Ink
                      label={label + " color"}
                      value={style[colorKey]}
                      onChange={(v) => override({ [colorKey]: v })}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </>
        )}
        {tool === "Shape" && (
          <>
            <DevSlider
              label="Bend"
              value={style.bend}
              min={-1}
              max={1}
              step={0.01}
              display={PERCENT}
              onChange={(bend) => override({ bend })}
            />
            <DevSlider
              label="Slant"
              value={style.slant}
              min={-32}
              max={32}
              display={ANGLE}
              onChange={(slant) => override({ slant })}
            />
            <h3>Sticker shape</h3>
            <div className="type-shapes">
              {Object.entries(cuts).map(([cut, label]) => (
                <button key={cut} aria-pressed={cut === (l.cut ?? "none")} onClick={() => setCut(cut as Cut)}>
                  <Specimen
                    ratio={1.5}
                    layer={{
                      ...reference,
                      cut: cut as Cut,
                      text: "Aa",
                      paper: l.paper ?? "#ff7850",
                      overrides: {
                        font: "book",
                        italic: true,
                        weight: 500,
                        tracking: -0.04,
                        color: cut === "none" ? "#ff582b" : "#251919",
                        shadow: 0,
                      },
                    }}
                  />
                  {label}
                </button>
              ))}
            </div>
            {badge && (
              <>
                <Ink label="Paper" value={l.paper ?? "#ff612d"} onChange={(paper) => change({ paper })} />
                <DevSlider
                  label="Border"
                  value={l.border ?? 0.035}
                  min={0}
                  max={0.12}
                  defaultValue={0.035}
                  display={PERCENT}
                  onChange={(border) => change({ border })}
                />
              </>
            )}
          </>
        )}
        {tool === "Place" && (
          <>
            <div className="type-line">
              <h3>Align to frame</h3>
              <button className="type-link" onClick={() => change({ x: 0.5, y: 0.7 })}>
                Lower third
              </button>
            </div>
            <div className="type-anchors">
              {ranges.flatMap((y, j) =>
                ranges.map((x, i) => (
                  <button
                    key={i + "-" + j}
                    aria-label={"Place " + ["top", "middle", "bottom"][j] + " " + ["left", "center", "right"][i]}
                    onClick={() => place(x, y)}
                  >
                    <span style={{ left: 20 + x * 60 + "%", top: 20 + y * 60 + "%" }} />
                  </button>
                )),
              )}
            </div>
            <DevSlider
              label="Horizontal"
              min={0}
              max={1}
              value={l.x}
              step={0.001}
              defaultValue={0.5}
              display={PERCENT}
              onChange={(x) => change({ x })}
            />
            <DevSlider
              label="Vertical"
              min={0}
              max={1}
              value={l.y}
              step={0.001}
              defaultValue={0.5}
              display={PERCENT}
              onChange={(y) => change({ y })}
            />
            <DevSlider
              label="Rotation"
              min={-180}
              max={180}
              value={l.rotation ?? 0}
              step={1}
              display={ANGLE}
              onChange={(rotation) => change({ rotation })}
            />
            <p className="type-hint">
              Drag to move. Hold Alt to skip snapping. Use the arrows to nudge or Shift for larger steps.
              Double-click the rotate handle to level.
            </p>
          </>
        )}
        {tool === "Looks" && (
          <>
            <div className="type-line">
              <h3>{l.kind === "caption" ? "Caption style" : "Type looks"}</h3>
              <button className="type-link" onClick={() => change({ overrides: {} })}>
                Reset to look
              </button>
            </div>
            <div className="type-looks">
              {looksFor(l.kind).map((item) => (
                <button
                  key={item.id}
                  title={item.mood}
                  aria-pressed={l.look === item.id}
                  onClick={() => change({ look: item.id, overrides: {} })}
                >
                  <Specimen
                    ratio={2.6}
                    layer={{
                      ...l,
                      kind: "text",
                      cut: "none",
                      text: l.text.trim().split("\n")[0] || item.name,
                      rotation: 0,
                      fit: true,
                      size: 0.2,
                      look: item.id,
                      overrides: {},
                    }}
                  />
                  {item.name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
