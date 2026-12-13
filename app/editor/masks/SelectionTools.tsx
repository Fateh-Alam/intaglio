"use client";
import { PERCENT } from "../../ui/sliderValues";

import { useMemo, useEffect, useRef, useState } from "react";
import { IconFocus2, IconLayersIntersect } from "@tabler/icons-react";
import { useEditorState } from "../hooks/useEditorState";
import { useMasks } from "./useMasks";
import { connectedObject, encodeMap, mapCoverage, type Seed, type Selection } from "../../lib/selection";
import { MAX_BRUSH_PARTS, MAX_MASK_PARTS } from "../../lib/maskGeometry";
import { Button, Switch } from "../../ui/Controls";
import { isDesktopApp } from "../../lib/platform";
import { DevSlider } from "../../ui/DevSlider";


export function DepthRange({ value, onChange }: { value: Selection; onChange: (v: Selection) => void }) {
  return (
    <>
      {value.kind === "depth" && (
        <>
          <DevSlider
            label="Lower depth"
            min={0}
            max={1}
            step={0.01}
            value={value.low}
            defaultValue={0.5}
            display={PERCENT}
            onChange={(v) => onChange({ ...value, low: Math.min(v, value.high) })}
          />
          <DevSlider
            label="Upper depth"
            min={0}
            max={1}
            step={0.01}
            value={value.high}
            defaultValue={1}
            display={PERCENT}
            onChange={(v) => onChange({ ...value, high: Math.max(v, value.low) })}
          />
          <DevSlider
            label="Depth falloff"
            min={0}
            max={0.5}
            step={0.01}
            value={value.falloff}
            defaultValue={0.05}
            display={PERCENT}
            onChange={(v) => onChange({ ...value, falloff: v })}
          />
        </>
      )}
      <Switch
        label="Invert selection"
        checked={value.invert}
        onChange={(invert) => onChange({ ...value, invert })}
      />
    </>
  );
}

function SelectionDialog({ kind, close }: { kind: Selection["kind"]; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cameraOriginal = useRef<HTMLInputElement>(null);
  const { imageSrc, settings, sourceFile } = useEditorState();
  const masks = useMasks();
  const canCombine =
    masks.activePlate &&
    masks.activeComponents.length < MAX_MASK_PARTS &&
    masks.activeComponents.filter((m) => m.type === "brush").length < MAX_BRUSH_PARTS;
  const [mode, setMode] = useState<"NEW" | "ADD" | "SUBTRACT" | "INTERSECT">("NEW");
  const [photo, setPhoto] = useState<ImageData>();
  const [depth, setDepth] = useState<Uint8Array>();
  const [strokes, setStrokes] = useState<Seed[][]>([]);
  const seeds = useMemo(() => strokes.flat(), [strokes]);
  const pending = useRef<Seed[]>([]);
  const [hair, setHair] = useState(0);
  const [snap, setSnap] = useState(0.55);
  const [remove, setRemove] = useState(false);
  const [tolerance, setTolerance] = useState(0.22);
  const [error, setError] = useState("");
  const [range, setRange] = useState<Selection>({
    kind,
    low: 0.5,
    high: 1,
    falloff: 0.05,
    invert: false,
    angle: settings.rotate,
    width: 0,
    height: 0,
    data: "",
  });
  const [ready, setReady] = useState(false);
  const field = useRef<Uint8Array | null>(null);
  const isDepth = kind === "depth";
  const request = useRef(0);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    let active = true;
    const image = new Image();
    image.onload = () => {
      if (!active) return;
      const scale = Math.min(1, 1536 / Math.max(image.naturalWidth, image.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(image.naturalWidth * scale));
      c.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = c.getContext("2d")!;
      ctx.drawImage(image, 0, 0, c.width, c.height);
      setPhoto(ctx.getImageData(0, 0, c.width, c.height));
    };
    image.onerror = () => setError("The original could not be opened.");
    image.src = imageSrc ?? "";
    return () => {
      active = false;
      modal.close();
    };
  }, [imageSrc]);
  useEffect(() => {
    if (!photo || !canvas.current) return;
    const { width, height } = photo;
    const c = canvas.current;
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d")!;
    const pixels = new ImageData(new Uint8ClampedArray(photo.data), width, height);
    const data = isDepth
      ? depth
      : seeds.length
        ? connectedObject(photo, seeds, tolerance * 100, snap, hair)
        : undefined;
    let count = 0;
    if (data)
      for (let i = 0; i < data.length; i++) {
        const a = mapCoverage(data[i], range) * 0.52;
        if (a > 0) count++;
        pixels.data[i * 4] = pixels.data[i * 4] * (1 - a) + 255 * a;
        pixels.data[i * 4 + 1] *= 1 - a;
        pixels.data[i * 4 + 2] *= 1 - a;
      }
    field.current = data ?? null;
    setReady(count > 0);
    ctx.putImageData(pixels, 0, 0);
    for (const p of seeds) {
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, Math.max(3, width / 160), 0, Math.PI * 2);
      ctx.fillStyle = p.remove ? "#181818" : "#fff";
      ctx.fill();
      ctx.strokeStyle = p.remove ? "white" : "#181818";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }, [depth, photo, range, isDepth, seeds, tolerance, snap, hair]);
  const [reading, setReading] = useState(false);
  const [camera, setCamera] = useState(false);
  async function readDepth(original: Blob) {
    if (!photo || reading) return;
    const token = ++request.current;
    setReading(true);
    setError("");
    setDepth(undefined);
    setCamera(false);
    try {
      if (original.size > 128 * 1024 * 1024) throw new Error("Choose an original up to 128 MB or a grayscale map.");
      const { invoke } = await import("@tauri-apps/api/core");
      const bytes = await invoke<ArrayBuffer>("camera_depth", new Uint8Array(await original.arrayBuffer()));
      if (token !== request.current) return;
      const header = new DataView(bytes);
      const w = header.getUint32(0, true),
        h = header.getUint32(4, true);
      if (
        !w ||
        !h ||
        w * h !== bytes.byteLength - 8 ||
        Math.abs((w * photo.height) / (h * photo.width) - 1) > 0.012
      )
        throw new Error("The camera depth does not align with this photo.");
      const map = new Uint8Array(bytes, 8);
      const output = new Uint8Array(photo.width * photo.height);
      for (let y = 0; y < photo.height; y++) {
        const v = Math.max(0, ((y + 0.5) * h) / photo.height - 0.5);
        const top = Math.floor(v) * w,
          bottom = Math.min(top + w, (h - 1) * w),
          dy = v - Math.floor(v);
        for (let x = 0; x < photo.width; x++) {
          const u = Math.max(0, ((x + 0.5) * w) / photo.width - 0.5);
          const left = Math.floor(u),
            right = Math.min(w - 1, left + 1),
            dx = u - left;
          const a = map[top + left] * (1 - dx) + map[top + right] * dx;
          const b = map[bottom + left] * (1 - dx) + map[bottom + right] * dx;
          output[y * photo.width + x] = Math.round(a * (1 - dy) + b * dy);
        }
      }
      setCamera(true);
      setDepth(output);
    } catch (e) {
      if (token === request.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
    }
  }
  async function load(file: File) {
    if (!photo) return;
    const token = ++request.current;
    setError("");
    setDepth(undefined);
    setCamera(false);
    try {
      const image = await createImageBitmap(file);
      try {
        if (token !== request.current) return;
        if (Math.abs((image.width * photo.height) / (image.height * photo.width) - 1) > 0.012)
          throw new Error("Match the map’s proportions to the uncropped photo.");
        const c = document.createElement("canvas");
        c.width = photo.width;
        c.height = photo.height;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(image, 0, 0, c.width, c.height);
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
        const values = new Uint8Array(c.width * c.height);
        for (let i = 0; i < values.length; i++)
          values[i] = Math.round(0.2126 * rgba[4 * i] + 0.7152 * rgba[4 * i + 1] + 0.0722 * rgba[4 * i + 2]);
        setDepth(values);
      } finally {
        image.close();
      }
    } catch (e) {
      if (token === request.current)
        setError(e instanceof Error ? e.message : "Choose a readable grayscale image.");
    }
  }
  function apply() {
    if (!photo || !field.current || !ready) return;
    const selection = { ...range, width: photo.width, height: photo.height, data: encodeMap(field.current) };
    if (mode === "NEW") masks.createMask("brush", selection);
    else if (canCombine && masks.activePlate) masks.addComponent(masks.activePlate.id, "brush", mode, selection);
    close();
  }
  return (
    <dialog
      ref={dialog}
      aria-label={isDepth ? "Depth mask" : "Object mask"}
      onCancel={e=>{if(e.target===e.currentTarget)close()}}
      onKeyDown={(e) => e.stopPropagation()}
      className="sg-photo-dialog m-auto max-h-[94dvh] w-[min(94vw,960px)] overflow-auto rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-panel)] p-5 text-[var(--ui-text)] backdrop:bg-black/70"
    >
      <div className="grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-lg bg-black/40">
          <canvas
            ref={canvas}
            className="block max-h-[min(62vh,620px)] max-w-full cursor-crosshair"
            aria-label="Selection on the original photo"
            style={{ touchAction: "none" }}
            onPointerCancel={() => {
              pending.current = [];
              setStrokes((s) => s.slice());
            }}
            onPointerUp={() => {
              const stroke = pending.current;
              pending.current = [];
              if (stroke.length) setStrokes((s) => [...s, stroke]);
            }}
            onPointerMove={(e) => {
              const marks = pending.current,
                last = marks.at(-1);
              if (!last || !photo || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const c = e.currentTarget,
                rect = c.getBoundingClientRect();
              const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
                y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
              const steps = Math.floor(Math.hypot((x - last.x) * c.width, (y - last.y) * c.height) / 4);
              if (!steps) return;
              const ctx = c.getContext("2d")!;
              ctx.beginPath();
              ctx.moveTo(last.x * c.width, last.y * c.height);
              ctx.lineTo(x * c.width, y * c.height);
              ctx.lineWidth = 6;
              ctx.strokeStyle = last.remove ? "#111" : "white";
              ctx.stroke();
              for (let i = 1; i <= steps; i++)
                marks.push({
                  x: last.x + ((x - last.x) * i) / steps,
                  y: last.y + ((y - last.y) * i) / steps,
                  remove: last.remove,
                });
            }}
            onPointerDown={(e) => {
              if (!photo) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = (e.clientX - rect.left) / rect.width,
                y = (e.clientY - rect.top) / rect.height;
              if (isDepth) {
                if (!depth) return;
                const d =
                  depth[
                    Math.min(photo.height - 1, Math.floor(y * photo.height)) * photo.width +
                      Math.min(photo.width - 1, Math.floor(x * photo.width))
                  ] / 255;
                setRange({ ...range, low: Math.max(0, d - 0.08), high: Math.min(1, d + 0.08) });
              } else if (e.isPrimary) {
                e.currentTarget.setPointerCapture(e.pointerId);
                pending.current = [{ x, y, remove: remove || e.altKey }];
              }
            }}
          />
        </div>
        <div className="space-y-3 text-xs">
          <h2 className="text-lg font-medium">{isDepth ? "Depth mask" : "Object mask"}</h2>
          <p className="leading-relaxed text-[var(--ui-text-2)]">
            {isDepth
              ? "Open a grayscale depth map aligned to the original. Black is 0%, white is 100%. Click the photo to isolate a depth."
              : "Paint inside the foreground. Hold Option or choose Background to keep areas out. Increase edge snapping to stop spills. Refine hair for soft edges."}
          </p>
          {isDepth ? (
            <>
              {isDesktopApp() && navigator.platform.startsWith("Mac") && (
                <div className="space-y-2">
                  {sourceFile && (
                    <Button
                      variant="secondary"
                      className="w-full"
                      disabled={!photo || reading}
                      onClick={() => void readDepth(sourceFile)}
                    >
                      {reading ? "Reading…" : "Read depth from photo"}
                    </Button>
                  )}
                  <input
                    type="file"
                    hidden
                    ref={cameraOriginal}
                    accept=".heic,.heif,.jpg,.jpeg,image/heic,image/heif,image/jpeg"
                    aria-label="Camera original"
                    onChange={(e) => {
                      const original = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      if (original) void readDepth(original);
                    }}
                  />
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={!photo || reading}
                    onClick={() => cameraOriginal.current?.click()}
                  >
                    Choose camera original…
                  </Button>
                  <p className="leading-relaxed text-[var(--ui-text-2)]">
                    Editing a copy? Choose its matching uncropped HEIC or JPEG with embedded depth. Check that the red overlay lines up.
                  </p>
                </div>
              )}
              {camera && <p role="status">Camera depth loaded. Nearer areas have higher values.</p>}
              <input
                type="file"
                disabled={!photo || reading}
                accept="image/png,image/jpeg,image/webp"
                aria-label="Depth map"
                className="w-full text-xs file:mr-2 file:rounded-lg file:bg-[var(--ui-control)] file:px-3 file:py-2 file:text-[var(--ui-text)]"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void load(file);
                }}
              />
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Mark subject or background">
                <Button variant={!remove ? "primary" : "secondary"} aria-pressed={!remove} onClick={() => setRemove(false)}>
                  Foreground
                </Button>
                <Button variant={remove ? "primary" : "secondary"} aria-pressed={remove} onClick={() => setRemove(true)}>
                  Background
                </Button>
                <Button
                  variant="ghost"
                  disabled={!seeds.length}
                  onClick={() => setStrokes(strokes.slice(0, -1))}
                >
                  Undo stroke
                </Button>
              </div>
              <DevSlider
                label="Tolerance"
                min={0.01}
                max={1}
                step={0.01}
                value={tolerance}
                defaultValue={0.22}
                display={PERCENT}
                onChange={setTolerance}
              />
              <DevSlider
                label="Edge snapping"
                min={0}
                max={1}
                step={0.01}
                defaultValue={0.55}
                value={snap}
                display={PERCENT}
                onChange={setSnap}
              />
              <DevSlider
                label="Refine hair"
                min={0}
                max={1}
                step={0.01}
                defaultValue={0}
                value={hair}
                display={PERCENT}
                onChange={setHair}
              />
            </>
          )}
          <DepthRange value={range} onChange={setRange} />
          {canCombine && (
            <label className="block">
              Combine with {masks.activePlate?.name}
              <select
                aria-label="Combine selection"
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                className="mt-1 block w-full rounded-lg bg-[var(--ui-control)] p-2"
              >
                <option value="NEW">Make a new mask</option>
                <option value="ADD">Add</option>
                <option value="SUBTRACT">Subtract</option>
                <option value="INTERSECT">Intersect</option>
              </select>
            </label>
          )}
          <p className="leading-relaxed text-[var(--ui-text-3)]">
            Red shows this selection before combining. Refine the result with Paint or Erase.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button disabled={reading || !ready} onClick={apply}>
              Apply mask
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function SelectionTools() {
  const [kind, setKind] = useState<Selection["kind"] | null>(null);
  return (
    <div className="my-2 grid grid-cols-2 gap-1.5">
      <Button variant="secondary" icon={<IconFocus2 size={15} />} onClick={() => setKind("object")}>
        Object mask
      </Button>
      <Button variant="secondary" icon={<IconLayersIntersect size={15} />} onClick={() => setKind("depth")}>
        Depth mask
      </Button>
      {kind && <SelectionDialog kind={kind} close={() => setKind(null)} />}
    </div>
  );
}
