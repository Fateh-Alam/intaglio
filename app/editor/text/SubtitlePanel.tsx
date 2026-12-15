"use client";
import React, { useEffect, useRef, useState } from "react";
import { IconPlayerPlayFilled, IconPlayerStopFilled, IconPlus, IconTrash, IconUpload } from "@tabler/icons-react";
import { saveFile } from "../../lib/platform";
import { useShell } from "../shell/useShell";
import { useEditorState } from "../hooks/useEditorState";
import { CAPTION_LOOKS, DEFAULT_LAYERS, type TitleDocument, type TitleLayer } from "./titleModel";
import { parseSrt, readCues, setCues, SUBTITLE_PREVIEW, toSrt, type Cue } from "./subtitles";
import { Specimen } from "./Proofs";
import { CaptionMeter } from "./Lettering";
import "./subtitles.css";

const preview = (detail: number | null) => window.dispatchEvent(new CustomEvent(SUBTITLE_PREVIEW, { detail }));

function ClockField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={0}
        step={0.001}
        defaultValue={value}
        className="type-input"
        aria-label={label + " (seconds)"}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.currentTarget.value = String(value);
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          const next = e.currentTarget.valueAsNumber;
          e.currentTarget.value = String(value);
          if (next !== value) onCommit(Math.round(next * 1000) / 1000);
        }}
      />
    </label>
  );
}

export function Subtitles({
  doc,
  replace,
  choose,
}: {
  doc: TitleDocument;
  replace: (doc: TitleDocument) => void;
  choose: (id: string) => void;
}) {
  const { setVideoExportOpen } = useShell();
  const { settings, imageInfo } = useEditorState();
  const aspect = imageInfo
    ? (imageInfo.width * settings.crop.width) / (imageInfo.height * settings.crop.height)
    : 0.8;
  const caption = doc.layers.find((l) => l.id === "caption") ?? DEFAULT_LAYERS[1];
  const cues = readCues(caption);
  const selected = caption.selectedCue ?? 0;
  const cue = cues[selected];
  const end = cues.at(-1)?.end ?? 0;
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState<number | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const revision = useRef(doc);
  useEffect(() => {
    revision.current = doc;
  }, [doc]);
  useEffect(
    () => () => {
      revision.current = { ...revision.current };
      preview(null);
    },
    [],
  );
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = (performance.now() - start) / 1000;
      if (elapsed >= end) {
        setPlaying(false);
        setTime(null);
        preview(null);
        return;
      }
      setTime(elapsed);
      preview(elapsed);
    }, 40);
    return () => clearInterval(timer);
  }, [playing, end]);

  function stop() {
    setPlaying(false);
    setTime(null);
    preview(null);
  }
  function edit(patch: Partial<TitleLayer>) {
    stop();
    setError("");
    const next = { ...caption, enabled: true, ...patch };
    const layers = doc.layers.some((l) => l.id === "caption")
      ? doc.layers.map((l) => (l.id === "caption" ? next : l))
      : [...doc.layers, next];
    replace({ ...doc, layers });
  }
  function add() {
    const track = [...cues, { start: end, end: end + 2, text: cues.length ? "Next line" : caption.text }];
    edit(setCues(track, cues.length));
    requestAnimationFrame(() => {
      textarea.current?.focus();
      textarea.current?.select();
    });
  }
  function changeTime(field: "start" | "end", value: number) {
    const target = { ...cue, [field]: value };
    if (
      !Number.isFinite(value) ||
      target.start < (cues[selected - 1]?.end ?? 0) ||
      target.end <= target.start ||
      target.end > (cues[selected + 1]?.start ?? 3600000) ||
      target.end >= 3600000
    ) {
      setError("Keep this cue between its neighbours, with the out point after the in point.");
      return;
    }
    const track = cues.map((c, i) => (i === selected ? target : c));
    edit(setCues(track, selected));
  }
  async function load(file: File) {
    try {
      const track = parseSrt(await file.text());
      if (revision.current !== doc) return;
      edit(setCues(track, 0));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the SRT file.");
    }
  }
  async function save(track: Cue[]) {
    if (track.some((c) => !c.text.trim() || /\n\s*\n/.test(c.text.trim()))) {
      setError("Remove empty lines in subtitle cues before saving.");
      return;
    }
    try {
      setError("");
      await saveFile(new Blob([toSrt(track)], { type: "application/x-subrip;charset=utf-8" }), "subtitles.srt");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save subtitles.");
    }
  }
  if (caption.locked)
    return (
      <div className="type-line">
        <h3>Subtitles</h3>
        <button className="type-link" onClick={() => choose("caption")}>
          View locked caption
        </button>
      </div>
    );
  return (
    <section className="type-subs">
      <div className="type-line">
        <h3>Subtitles</h3>
        <button
          className="type-link"
          onClick={() => {
            if (!caption.enabled) edit({});
            choose("caption");
          }}
        >
          Style &amp; position
        </button>
      </div>
      <textarea
        ref={textarea}
        className="type-input"
        rows={2}
        aria-label="Subtitle text"
        value={caption.text}
        onChange={(e) => edit({ text: e.currentTarget.value })}
      />
      <CaptionMeter layer={caption} aspect={aspect} />
      <div className="type-looks">
        {CAPTION_LOOKS.map((item) => {
          const patch: Partial<TitleLayer> = {
            look: item.id,
            overrides: {},
            cut: "none",
            align: "center",
            rotation: 0,
            fit: false,
          };
          return (
            <button
              key={item.id}
              aria-pressed={caption.enabled && caption.look === item.id}
              onClick={() => edit(patch)}
            >
              <Specimen
                ratio={4.2}
                layer={{ ...caption, ...patch, text: "One more take.", size: 0.1, fit: true }}
              />
              {item.name}
            </button>
          );
        })}
      </div>
      <div className="type-line">
        <h3>{cue ? "Cue " + (selected + 1) + " of " + cues.length : "Timing"}</h3>
        <button className="type-link" onClick={add}>
          <IconPlus size={14} />
          {cue ? "Add cue" : "Start timing"}
        </button>
      </div>
      {!caption.enabled && (
        <button className="type-link" onClick={() => edit({})}>
          Show subtitle on photo
        </button>
      )}
      {cue && (
        <>
          <div className="sub-deck">
            <div className="sub-track" aria-hidden>
              {cues.map((c, i) => (
                <i
                  key={i}
                  data-on={i === selected}
                  style={{ left: (c.start / end) * 100 + "%", width: ((c.end - c.start) / end) * 100 + "%" }}
                />
              ))}
              {time !== null && <b style={{ left: (time / end) * 100 + "%" }} />}
            </div>
            <div className="type-line">
              <button
                disabled={!caption.enabled}
                onClick={() => {
                  if (playing) stop();
                  else {
                    preview(0);
                    setTime(0);
                    setPlaying(true);
                  }
                }}
              >
                {playing ? <IconPlayerStopFilled size={13} /> : <IconPlayerPlayFilled size={13} />}
                {playing ? "Stop preview" : "Preview track"}
              </button>
              <output>
                {(time ?? cue.start).toFixed(2)} / {end.toFixed(2)} s
              </output>
            </div>
          </div>
          <div className="sub-times" key={selected + "-" + cue.start + "-" + cue.end}>
            <ClockField label="In" value={cue.start} onCommit={(v) => changeTime("start", v)} />
            <ClockField label="Out" value={cue.end} onCommit={(v) => changeTime("end", v)} />
            <button
              className="type-key"
              aria-label={cues.length === 1 ? "Remove timing" : "Delete cue"}
              onClick={() => {
                const track = cues.filter((_, i) => i !== selected);
                edit(setCues(track, Math.max(0, selected - 1)));
              }}
            >
              <IconTrash size={15} />
            </button>
          </div>
          <div className="sub-list ui-scroll">
            {cues.map((c, i) => (
              <button key={i} aria-pressed={selected === i} onClick={() => edit(setCues(cues, i))}>
                <code>{c.start.toFixed(2)} s</code>
                <span>{c.text || "Empty cue"}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="type-hint">
          {error}
        </p>
      )}
      <div className="type-line">
        <label className="type-link">
          <IconUpload size={14} />
          Import SRT
          <input
            type="file"
            accept=".srt"
            aria-label="Import SRT"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void load(file);
              e.target.value = "";
            }}
          />
        </label>
        {cue && (
          <button className="type-link" onClick={() => void save(cues)}>
            Save SRT
          </button>
        )}
      </div>
      <p className="type-hint">
        {cue
          ? "Still exports use the selected cue. Motion prints use the track for up to 12 seconds. Save SRT keeps every cue."
          : "Start timing to turn this still caption into a subtitle track. Importing SRT replaces the caption and its timing."}
      </p>
      {cue && (
        <button
          disabled={!caption.enabled}
          className="type-add"
          onClick={() => {
            stop();
            setVideoExportOpen(true);
          }}
        >
          Export video…
        </button>
      )}
    </section>
  );
}
