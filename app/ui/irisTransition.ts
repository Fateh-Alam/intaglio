import { flag } from "./localPreferences";
import edgeprint from "../components/brand/edgeprint.json";
import type { InterfaceMode } from "./Interface";

const step = 2 * Math.PI / 9;
const cos = Math.cos(step), sin = Math.sin(step);
const closeAt = 350, reopenAt = 500, endAt = 1060;
let finishPrevious: (() => void) | undefined;

function smooth(value: number) {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}

/** The trailing edge of each leaf is the next leaf's cutting edge, rotated
 * exactly one station. All dimensions are relative to the half-diagonal. */
function drawIris(ctx: CanvasRenderingContext2D, mark: Path2D, warm: boolean, time: number, hub?: DOMRect, photo?: HTMLCanvasElement | null) {
  const { canvas } = ctx;
  const width = Math.max(1, window.innerWidth), height = Math.max(1, window.innerHeight);
  const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2_100_000 / (width * height)));
  const w = Math.round(width * scale), h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const axisX = hub ? (hub.left + .61 * hub.width) * scale : w/2;
  const axisY = hub ? (hub.top + .66 * hub.height) * scale : h/2;
  const unit = Math.hypot(Math.max(axisX,w-axisX), Math.max(axisY,h-axisY));
  const open = 1 - smooth(time / closeAt) + smooth((time - reopenAt) / (endAt - reopenAt));
  const r = 1.09 * open;
  const rotation = (warm ? 1 : -1) * (1.17 * (1 - open) + .21 * smooth(time / endAt));
  ctx.resetTransform();
  if (open) {
    ctx.clearRect(0, 0, w, h);
    // Keep the wheel centre fixed as the iris advances over the style trial.
    if (hub && photo?.width && photo.height) {
      const push = smooth((1 - open) * 2.2);
      const zoom = 1 + push * 3.2;
      const dw = hub.width * scale * zoom, dh = hub.height * scale * zoom;
      ctx.globalAlpha = push;
      ctx.drawImage(photo,axisX-.61*dw,axisY-.66*dh,dw,dh);
      ctx.globalAlpha = 1;
    }
  } else {
    // WebKit antialiases even coincident edges. Seal the last hairlines
    // before the live editor changes underneath the closed diaphragm.
    ctx.fillStyle = "#090911";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.setTransform(unit, 0, 0, unit, axisX, axisY);
  ctx.rotate(rotation);

  // Arc centres sit beyond the tips. Sweeping the same radius with the
  // opposite winding closes a blade without stretching its polished bevel.
  const x = r + 1.23, y = -.23;
  const radius = Math.hypot(1.23, y), tip = Math.atan2(-y, -1.23);
  const px = x * cos + y * sin, py = y * cos - x * sin;
  const lip = new Path2D();
  lip.moveTo(r * cos, -r * sin);
  lip.quadraticCurveTo(.974 * r, -.355 * r, r, 0);
  lip.arc(x, y, radius, tip, Math.PI / 2, true);
  const leaf = new Path2D(lip);
  leaf.arc(px, py, radius, Math.PI / 2 - step, tip - step);
  leaf.closePath();

  // A recessed shadow below the preceding leaf, then brushed colour and
  // grazing light. Keep the key light fixed while the mechanism rotates.
  const paint = ctx.createRadialGradient(px, py, radius, px, py, radius + .7);
  const stops = warm
    ? ["#170910", "#6d161b", "#e82a13", "#ff632b", "#ff3f13", "#af1830"]
    : ["#07090d", "#24272d", "#50545b", "#979a9e", "#656970", "#33373f"];
  [0, .03, .13, .48, .78, 1].forEach((at, i) => paint.addColorStop(at, stops[i]));
  const ribs = ctx.createRadialGradient(px, py, radius, px, py, radius+.64);
  for(let i=0;i<=48;i++){
    ribs.addColorStop(i/48, i%2 ? "#ffb39014" : "#23071314");
  }
  const bevel = ctx.createRadialGradient(x, y, radius - .025, x, y, radius);
  bevel.addColorStop(0, "#ffffff00");
  bevel.addColorStop(.74, warm ? "#ffbea36b" : "#ff603f77");
  bevel.addColorStop(.89, "#fffcdbce");
  bevel.addColorStop(1, "#160b1326");
  ctx.lineJoin = "round";
  for (let i = 0; i < 9; i++) {
    const light = .5 + .5 * Math.cos(rotation + i * step + 2);
    ctx.strokeStyle = "#090911";
    ctx.lineWidth = 3 / unit;
    ctx.stroke(leaf);
    ctx.fillStyle = paint;
    ctx.fill(leaf);
    ctx.fillStyle = `rgba(6,7,15,${.01 + .57 * light})`;
    ctx.fill(leaf);
    ctx.fillStyle = ribs;
    ctx.fill(leaf);
    ctx.fillStyle = bevel;
    ctx.fill(leaf);
    ctx.rotate(step);
  }
  for (let i = 0; i < 9; i++) {
    ctx.lineWidth = 1.6 / unit;
    ctx.strokeStyle = warm ? "#ffb488bb" : "#ff986faa";
    ctx.stroke(lip);
    ctx.rotate(step);
  }

  ctx.rotate(-rotation);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, "#090810ee");
  shade.addColorStop(.28, "#0e0a1700");
  shade.addColorStop(1, "#03061292");
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.globalCompositeOperation = "source-over";
  if (!open) {
    const size = Math.min(78 * scale, .14 * Math.min(w, h)) / unit;
    ctx.globalAlpha = smooth((time - closeAt) / 38) * smooth((reopenAt - time) / 45);
    ctx.scale(size / 100, size / 100);
    ctx.translate(-50, -50);
    ctx.fillStyle = "#fff5e6";
    ctx.fill(mark, "evenodd");
    ctx.globalAlpha = 1;
  }
}

/** A transient top layer only. The caller owns the live photo and the
 * synchronous style change. Never leave a pending choice behind a paused RAF. */
export function irisTransition(mode: InterfaceMode, commit: () => void): void {
  finishPrevious?.();
  if (typeof document === "undefined" || !document.body || document.hidden || flag("reduceMotion") ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || typeof Path2D === "undefined") {
    commit();
    return;
  }

  const canvas = document.createElement("canvas");
  let frame = 0, timeout = 0, committed = false;
  function apply() {
    if (committed) return;
    committed = true;
    commit();
  }
  function finish() {
    if (finishPrevious !== finish) return;
    finishPrevious = undefined;
    cancelAnimationFrame(frame);
    window.clearTimeout(timeout);
    document.removeEventListener("visibilitychange", finish);
    window.removeEventListener("pagehide", finish);
    canvas.remove();
    canvas.width = 0;
    apply();
  }
  finishPrevious = finish;

  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) return finish();
    const mark = new Path2D(edgeprint.mark);
    const photo = document.querySelector<HTMLCanvasElement>('dialog[open][data-scene="style"] .op-photo canvas[data-live]');
    const hub = photo?.getBoundingClientRect();
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;margin:0;border:0;padding:0;width:100%;height:100%;background:transparent;z-index:2147483647;pointer-events:none";
    const parent = document.querySelector("dialog[open]") ?? document.body;
    parent.appendChild(canvas);
    if (canvas.showPopover) {
      canvas.popover = "manual";
      canvas.showPopover();
    }
    document.addEventListener("visibilitychange", finish);
    window.addEventListener("pagehide", finish);
    timeout = window.setTimeout(finish, endAt + 200);
    const start = performance.now();
    const tick = (now: number) => {
      if (!canvas.isConnected || now - start >= endAt) return finish();
      const time = now - start;
      try {
        // Even a slow first frame must paint the shutter closed before swapping.
        drawIris(ctx, mark, mode === "tactile", committed ? time : Math.min(time, closeAt + 40), hub, photo);
      } catch {
        return finish();
      }
      frame = requestAnimationFrame(tick);
      if (time >= closeAt) apply();
    };
    frame = requestAnimationFrame(tick);
  } catch {
    finish();
  }
}
