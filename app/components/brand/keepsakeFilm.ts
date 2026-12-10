import outline from "./edgeprint.json";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
function ease(value: number) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

const silver = [[240, 230, 214], [192, 138, 107], [214, 216, 220], [173, 170, 163], [231, 203, 176]];
const printInk = [52, 38, 30];
const inkSteps = Array.from({ length: 33 }, (_, step) =>
  silver.map(tone => "rgb(" + tone.map((c, i) => Math.round(mix(c, printInk[i], step / 32))).join(" ") + ")"));

/** The same grains are projected into the die, the floating type and the ink on the actual letter. */
export function projectKeepsake(canvas: HTMLCanvasElement, heading: HTMLElement, finish: () => void) {
  const context = canvas.getContext("2d");
  const sampler = document.createElement("canvas");
  sampler.width = 470;
  sampler.height = 158;
  const ink = sampler.getContext("2d", { willReadFrequently: true });
  if (!context || !ink) { finish(); return () => {}; }

  const plate = new Path2D(outline.mark);
  const room = canvas.closest("dialog")!;
  const header = room.querySelector("header")!;
  const baseline = heading.querySelector("i")!;
  const range = document.createRange();
  range.selectNodeContents(heading.firstChild!);
  const type = getComputedStyle(heading);
  const fontSize = 95;
  const font = type.fontStyle + " " + type.fontWeight + " " + fontSize + "px " + type.fontFamily;
  const tracking = (parseFloat(type.letterSpacing) || 0) * fontSize / parseFloat(type.fontSize);
  const text = heading.textContent!.trim();
  ink.font = font;
  ink.letterSpacing = tracking + "px";
  ink.fillText(text, 26, 110);
  const alpha = ink.getImageData(0, 0, sampler.width, sampler.height).data;
  const letters: number[] = [];
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let y = 0; y < sampler.height; y += 2) {
    for (let x = 0; x < sampler.width; x += 2) {
      if (alpha[(y * sampler.width + x) * 4 + 3] < 110) continue;
      const px = x - 26, py = y - 110;
      letters.push(px, py);
      left = Math.min(left, px); right = Math.max(right, px);
      top = Math.min(top, py); bottom = Math.max(bottom, py);
    }
  }
  if (!letters.length) { finish(); return () => {}; }

  let seed = 601;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const grains = Array.from({ length: innerWidth < 640 ? 1750 : 2850 }, (_, i) => {
    let x, y;
    do { x = 6 + random() * 88; y = 14 + random() * 73; } while (!ink.isPointInPath(plate, x, y, "evenodd"));
    const point = 2 * Math.floor(random() * letters.length / 2);
    return {
      sx: random() * 1.5 - .25, sy: random() * 1.4 - .2,
      mx: (x - 50) / 88, my: (y - 50.5) / 88, wx: letters[point], wy: letters[point + 1],
      phase: random() * Math.PI * 2, lag: random() * .46, size: .65 + random() * 1.15, tone: i % silver.length,
    };
  });

  let width = 1, height = 1, paperX = 0, paperY = 0, paperScale = 1, frame = 0;
  function resize() {
    const gateTop = header.getBoundingClientRect().bottom - room.getBoundingClientRect().top;
    room.style.setProperty("--ds-gate-top", gateTop + "px");
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    context!.setTransform(scale, 0, 0, scale, 0, 0);
    paperX = range.getBoundingClientRect().left - rect.left;
    paperY = baseline.getBoundingClientRect().top - rect.top;
    paperScale = parseFloat(getComputedStyle(heading).fontSize) / fontSize;
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas); observer.observe(header); observer.observe(heading);
  const start = performance.now();

  function paint(now: number) {
    const t = (now - start) / 1000;
    if (t >= 6.35) { observer.disconnect(); finish(); return; }
    const ctx = context!;
    ctx.clearRect(0, 0, width, height);
    const size = Math.min(width * .57, height * .46, 430);
    const cx = width * .5, cy = height * .49;
    const floatScale = Math.min(width * .79 / (right - left), height * .33 / (bottom - top), 2.3);
    const settle = ease((t - 4.39) / 1.48);
    const textScale = mix(floatScale, paperScale, settle);
    const textX = mix(cx - (left + right) / 2 * floatScale, paperX, settle);
    const textY = mix(cy - (top + bottom) / 2 * floatScale, paperY, settle);
    const paper = ease((t - 4.63) / 1.32);
    const solidInk = ease((t - 5.52) / .77);
    if (t >= 4.39) {
      room.style.setProperty("--ds-print", String(paper));
      room.style.setProperty("--ds-ink-density", String(solidInk));
      room.style.setProperty("--ds-body-density", String(ease((t - 5.52) / .79)));
    }

    // A single travelling reflection makes the die read as metal at the point of registration.
    const impression = ease((t - 1.34) / .56) * (1 - ease((t - 2.18) / .54));
    if (impression > 0) {
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(size / 88, size / 88); ctx.translate(-50, -50.5);
      const face = ctx.createLinearGradient(9, 5, 85, 87);
      face.addColorStop(0, "#98806e"); face.addColorStop(.42, "#c1bbb1"); face.addColorStop(.66, "#efe8dc"); face.addColorStop(1, "#71665c");
      ctx.fillStyle = face; ctx.globalAlpha = impression * .76; ctx.fill(plate, "evenodd");
      ctx.clip(plate, "evenodd");
      const edge = mix(-24, 133, clamp((t - 1.43) / 1.12));
      const glint = ctx.createLinearGradient(edge - 13, 0, edge + 13, 5);
      glint.addColorStop(0, "#fff6df00"); glint.addColorStop(.5, "#fff6df"); glint.addColorStop(1, "#fff6df00");
      ctx.globalAlpha = impression * .8; ctx.fillStyle = glint; ctx.fillRect(0, 0, 100, 100);
      ctx.restore();
    }

    const tones = inkSteps[Math.round(paper * 32)];
    const wordBody = ease((t - 3.24) / .58) * (1 - solidInk);
    if (wordBody > 0) {
      ctx.save();
      ctx.translate(textX, textY); ctx.scale(textScale, textScale);
      ctx.font = font; ctx.letterSpacing = tracking + "px";
      ctx.fillStyle = tones[0]; ctx.globalAlpha = .67 * wordBody;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    for (const grain of grains) {
      const acquire = ease((t - .12 - grain.lag) / 1.45);
      const change = ease((t - 2.18 - grain.lag * .55) / 1.17);
      const curve = Math.sin(Math.PI * acquire);
      let x = mix(grain.sx * width, cx + grain.mx * size, acquire) + Math.cos(grain.phase + t) * curve * size * .26;
      let y = mix(grain.sy * height, cy + grain.my * size, acquire) + Math.sin(grain.phase - t) * curve * size * .24;
      x = mix(x, textX + grain.wx * textScale, change) + Math.sin(change * Math.PI) * Math.sin(grain.phase) * size * .11;
      y = mix(y, textY + grain.wy * textScale, change) + Math.sin(change * Math.PI) * Math.cos(grain.phase) * size * .12;
      ctx.fillStyle = tones[grain.tone];
      ctx.globalAlpha = (.5 + .5 * acquire) * (1 - solidInk);
      const diameter = grain.size * Math.min(1.5, width / 650 + .55) * (1 - .48 * settle);
      ctx.fillRect(x, y, diameter, diameter);
    }
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(paint);
  }
  frame = requestAnimationFrame(paint);
  return () => { cancelAnimationFrame(frame); observer.disconnect(); };
}
