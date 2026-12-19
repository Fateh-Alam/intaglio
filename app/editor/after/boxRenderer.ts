import { editionMarks, editionTitle, papers, printFace, type Design, type PrintFace } from "./edition";

type BoxPrint = {
  design: Design;
  image: HTMLImageElement;
  look: string;
};
type Drag = {
  id: number;
  x: number;
  y: number;
  ax: number;
  ay: number;
  moved: boolean;
};

// Draw directly on all six sides. When the box is turned the artwork stays put
// and the highlight moves across the paper independently of the print texture.
export function mountBox(host: HTMLElement, compact: boolean) {
  const scale = compact ? .35 : 1;
  const W = 960, H = 1280, D = 370, tau = Math.PI * 2;
  const stage = document.createElement("div"), volume = document.createElement("div");
  stage.className = "sg-bx-stage";
  volume.className = "sg-bx-volume";
  stage.tabIndex = 0;
  stage.setAttribute("role", "button");
  stage.setAttribute("aria-label", "Turn recipe box. Drag or use the arrow keys to rotate.");
  const shadows = [0, 1].map(() => {
    const el = document.createElement("div");
    el.className = "sg-bx-cast";
    stage.append(el);
    return el;
  });
  host.replaceChildren(stage);
  stage.append(volume);
  const faces = Array.from({ length: 6 }, (_, i) => {
    const el = document.createElement("div"), c = document.createElement("canvas");
    el.className = "sg-bx-face";
    const width = (i === 1 || i === 3) ? D : W;
    const height = i < 4 ? H : D;
    c.width = Math.ceil(width * scale);
    c.height = Math.ceil(height * scale);
    el.append(c);
    volume.append(el);
    return { c, el, width, height };
  });
  const grain = document.createElement("canvas");
  grain.width = grain.height = 224;
  const nc = grain.getContext("2d")!, pixels = nc.createImageData(224, 224);
  let seed = 77;
  for (let n = 0; n < pixels.data.length; n += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels.data[n] = pixels.data[n + 1] = pixels.data[n + 2] = (seed & 65536) ? 255 : 0;
    pixels.data[n + 3] = (seed >>> 24) % 24;
  }
  nc.putImageData(pixels, 0, 0);
  let ctx: CanvasRenderingContext2D;
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function circle(x: number, y: number, r: number, color?: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    if (color) {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function star(x: number, y: number, r: number, col: string, k = 5) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < k; i++) {
      ctx.lineTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r * Math.sin(tau / k), -r * Math.cos(tau / k));
      ctx.rotate(tau / k);
    }
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();
  }

  function print(text: string, x: number, y: number, size: number, width: number, color: string, font: PrintFace = "Mono", align: CanvasTextAlign = "left", fill = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.font = printFace(font, size);
    const m = ctx.measureText(text), mw = Math.max(.1, m.width);
    ctx.scale(fill ? width / mw : Math.min(1, width / mw), 1);
    ctx.textAlign = align;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function headline(label: string, y: number, height: number, color: string, font: PrintFace = "Condensed") {
    const pieces = label.split(" ");
    let lines = [label];
    if (label.length > 13 && pieces.length > 1) {
      let delta = Infinity;
      for (let i = 1; i < pieces.length; i++) {
        const a = pieces.slice(0, i).join(" "), b = pieces.slice(i).join(" ");
        if (Math.abs(a.length - b.length) < delta) {
          delta = Math.abs(a.length - b.length);
          lines = [a, b];
        }
      }
    }
    const h = height / lines.length;
    for (const [i, line] of lines.entries()) {
      ctx.save();
      const word = font === "Condensed" ? line.toUpperCase() : line;
      ctx.font = printFace(font, 200);
      const m = ctx.measureText(word);
      const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || m.width;
      const up = m.actualBoundingBoxAscent || 146, down = m.actualBoundingBoxDescent || 0;
      const sx = Math.min(860 / w, h * 2.2 / (up + down)), sy = h * .91 / (up + down);
      ctx.translate((W - w * sx) * .5, y + h * (i + .045));
      ctx.scale(sx, sy);
      ctx.fillStyle = color;
      ctx.fillText(word, m.actualBoundingBoxLeft || 0, up);
      ctx.restore();
    }
  }

  function sign(x: number, y: number, r: number, color: string, bg: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / 50, r / 50);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 50, Math.PI * i / 3, 0, tau);
      ctx.fillStyle = color;
      ctx.fill();
    }
    circle(0, 0, 11, bg);
    ctx.restore();
  }

  function stamp(bg: string, fg: string, n: string) {
    sign(82, 83, 42, fg, bg);
    print("Silvergrain", 143, 104, 61, 450, fg, "Grotesk");
    print("RECIPE  /  " + n, 906, 96, 31, 315, fg, "Mono", "right");
    rect(48, 147, 864, 3, fg);
  }

  function photo(im: HTMLImageElement, x: number, y: number, w: number, h: number, zoom = 1, cx = .5, cy = .5) {
    if (!im)
      return;
    const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
    if (!sw || !sh)
      return;
    const f = Math.max(w / sw, h / sh) * zoom, fw = w / f, fh = h / f;
    ctx.drawImage(im, Math.min(sw - fw, Math.max(0, cx * sw - fw * .5)), Math.min(sh - fh, Math.max(0, cy * sh - fh * .5)), fw, fh, x, y, w, h);
  }

  function crop(im: HTMLImageElement, x: number, y: number, r: number, zoom: number) {
    ctx.save();
    circle(x, y, r);
    ctx.clip();
    photo(im, x - r, y - r, 2 * r, 2 * r, zoom, .6, .55);
    ctx.restore();
  }

  function decorate({ design: { title, paper, variant }, image, look }: BoxPrint) {
    const scheme = papers[paper] ?? papers[0];
    const { paper: p, ink: k, accent: a } = scheme;
    const lum = (hex: string) => {
      let s = hex.slice(1);
      if (s.length === 3)
        s = s.replace(/./g, "$&$&");
      const x = parseInt(s, 16);
      return (x >> 16) * .28 + ((x >> 8) & 255) * .59 + (x & 255) * .13;
    };
    const dark = lum(k) < lum(p) ? k : p, light = dark === k ? p : k, ac = lum(a) > 135 ? dark : light;
    const { label, treatment, hash, serial, code } = editionMarks(title, look);
    const index = Math.abs(variant | 0) % 3;
    const bg = [p, dark, a][index], fg = [k, light, ac][index];
    const fold = (i: number, base: string) => {
      const face = faces[i];
      ctx = face.c.getContext("2d")!;
      ctx.setTransform(face.c.width / face.width, 0, 0, face.c.height / face.height, 0, 0);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingQuality = "high";
      rect(0, 0, W, H, base);
    };
    const finish = () => {
      ctx.fillStyle = ctx.createPattern(grain, "repeat")!;
      ctx.fillRect(0, 0, W, H);
    };
    const bottom = () => {
      rect(48, 1176, 864, 3, fg);
      print(treatment, 48, 1241, 34, 505, fg, "Mono");
      print("SG–" + code, 911, 1241, 31, 321, fg, "Mono", "right");
    };

    // Cover.
    fold(0, bg);
    if (index === 0) {
      stamp(bg, fg, serial);
      // A pinwheel of irregular cut-paper iris blades, registered around the image circle.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 183, W, 664);
      ctx.clip();
      rect(0, 183, W, 664, a);
      ctx.translate(480, 515);
      ctx.rotate(hash / 4294967296 * tau);
      const count = 18 + hash % 5;
      for (let j = 0; j < count; j++) {
        ctx.beginPath();
        ctx.moveTo(0, -152);
        ctx.bezierCurveTo(28, -359, 289, -393, 182, -700);
        ctx.lineTo(283, -695);
        ctx.bezierCurveTo(372, -365, 71, -335, 26, -154);
        ctx.closePath();
        ctx.fillStyle = k;
        ctx.fill();
        ctx.rotate(tau / count);
      }
      circle(0, 0, 253, p);
      circle(0, 0, 228, k);
      crop(image, 0, 0, 215, 1.22);
      ctx.restore();
      circle(680, 375, 71, a);
      star(680, 375, 61, ac, 5);
      headline(label, 880, 263, k);
    }
    else if (index === 1) {
      stamp(bg, fg, serial);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 188, W, 697);
      ctx.clip();
      photo(image, 0, 188, W, 697, 1, .49, .51);
      ctx.translate(480, 522);
      ctx.rotate(-.24);
      ctx.translate(-480, -522);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-220, 430 + i * 68, 1400, 18 + i * 6);
        ctx.clip();
        rect(-220, 156, 1400, 920, a);
        ctx.translate(-100 * i, 0);
        ctx.rotate(.24);
        photo(image, -52, -181, 1590, 1410, 1.19, .53, .57);
        ctx.restore();
      }
      ctx.restore();
      ctx.save();
      ctx.translate(802, 336);
      ctx.rotate(.2);
      circle(0, 0, 103, a);
      sign(0, 0, 77, ac, a);
      ctx.restore();
      rect(0, 871, W, 14, a);
      headline(label, 913, 225, fg, "Serif");
    }
    else {
      stamp(bg, fg, serial);
      headline(label, 179, 250, fg);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 460, W, 679);
      ctx.clip();
      // Repeated rounded apertures descend like the bellows of a folded camera.
      const c = [k, p, a];
      for (let j = 9; j >= 0; j--) {
        ctx.save();
        ctx.translate(353 + j * 36, 839 - j * 19);
        ctx.rotate(-.45 + j * .125);
        ctx.beginPath();
        ctx.roundRect(-275, -270, 550, 540, 135);
        ctx.clip();
        if (j === 0)
          photo(image, -275, -270, 550, 540, 1.11, .48, .53);
        else
          rect(-275, -270, 550, 540, c[j % 3]);
        ctx.restore();
      }
      star(138, 559, 99, ac, 4);
      star(821, 1034, 84, ac, 6);
      ctx.restore();
    }
    bottom();
    finish();

    // Title spine.
    fold(1, index === 2 ? p : a);
    const spine = index === 2 ? k : ac;
    sign(D / 2, 131, 79, spine, index === 2 ? p : a);
    rect(40, 260, D - 80, 3, spine);
    ctx.save();
    ctx.translate(105, 300);
    ctx.rotate(Math.PI / 2);
    print(label.toUpperCase(), 0, 0, 200, 785, spine, "Condensed", "left", true);
    ctx.restore();
    rect(40, 1125, D - 80, 3, spine);
    print("Nº " + serial, D * .5, 1220, 66, D - 80, spine, "Grotesk", "center");
    finish();

    // Back.
    fold(2, p);
    stamp(p, k, serial);
    photo(image, 49, 190, 862, 719, 1, .51, .53);
    circle(821, 895, 81, a);
    sign(821, 895, 60, ac, a);
    print("FROM THE FILM VAULT", 49, 987, 28, 566, k);
    print(label, 46, 1090, 93, 863, k, "Grotesk");
    rect(48, 1141, 864, 3, k);
    print(treatment, 49, 1226, 34, 502, k);
    print("SG–" + code, 912, 1226, 31, 321, k, "Mono", "right");
    finish();

    // Batch code spine.
    fold(3, k);
    ctx.save();
    ctx.translate(179, 61);
    ctx.rotate(Math.PI / 2);
    print("Silvergrain", 0, 0, 105, 652, p, "Grotesk");
    print("PHOTO RECIPE    /    " + serial, 0, 86, 37, 704, p);
    ctx.restore();
    for (let n = 0; n < 21; n++) {
      rect(51, 777 + n * 17, 268, ((hash >> n) & 7) + 4, p);
    }
    print(code, 185, 1210, 47, 280, p, "Mono", "center");
    finish();

    [4, 5].forEach(i => {
      fold(i, bg);
      // Die-cut thumb notch, flap crease and sealed printed dust ears.
      rect(0, 0, 15, D, fg);
      rect(W - 15, 0, 15, D, fg);
      ctx.save();
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 7;
      ctx.shadowColor = "#0008";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W - 12, D - 20);
      ctx.lineTo(533, D - 20);
      ctx.arc(480, D - 20, 53, 0, Math.PI, true);
      ctx.lineTo(12, D - 20);
      ctx.closePath();
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.restore();
      if (i === 4) {
        sign(183, 164, 66, fg, bg);
        print("Silvergrain", 273, 203, 94, 565, fg, "Grotesk");
      } else {
        // The underside carries a printer’s mark. The same edition always
        // gets the same expression, including when a friend opens its link.
        const mark = (hash >>> 4) % 6;
        ctx.save();
        ctx.translate(187, 174);
        ctx.rotate(-.15);
        circle(0, 0, 110, fg);
        circle(0, 0, 99, bg);
        circle(0, 0, 88, fg);
        circle(-32, -20, 13, bg);
        if (mark % 3 === 0) star(31, -20, 29, bg, 4);
        else if (mark % 3 === 1) rect(14, -26, 36, 12, bg);
        else circle(32, -20, 13, bg);
        ctx.beginPath();
        ctx.moveTo(-44, 18);
        ctx.quadraticCurveTo(4, 92 - mark * 6, 49, 9);
        ctx.strokeStyle = bg;
        ctx.lineWidth = 11;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.restore();
        print("Noice.", 340, 207, 144, 450, fg, "Grotesk");
        print("PRESS CHECK   0" + (mark + 1) + " / 06", 344, 269, 26, 477, fg, "Mono");
        star(844, 105, 49, fg, mark + 4);
      }
      finish();
    });
  }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0, height = 0, depth = 0, distance = 1, ry = -25, rx = -14, vy = 0, vx = 0, ty = ry, tx = rx, frame = 0, prev = 0;
  let drag: Drag | null = null;
  function place() {
    const rad = Math.PI / 180, cosY = Math.cos(ry * rad), sinY = Math.sin(ry * rad);
    const cosX = Math.cos(rx * rad), sinX = Math.sin(rx * rad);
    const transform = "translate(-50%, -50%) perspective(" + distance + "px) rotateX(" + rx + "deg) rotateY(" + ry + "deg) ";
    for (let i = 0; i < 6; i++) {
      const angle = (ry + i * 90) * rad;
      const z = i < 4 ? Math.cos(angle) * cosX : (i === 4 ? -sinX : sinX);
      // WebKit may show the canvas on the far side through the front panel.
      // Each face is visible only when its normal points towards the viewer.
      const half = (i >= 4 ? height : i % 2 ? width : depth) * .5;
      faces[i].el.style.visibility = z * distance > half ? "visible" : "hidden";
      faces[i].el.style.transform = transform + (i >= 4 ? "rotateX(" + (i === 4 ? 90 : -90) + "deg)" : "rotateY(" + 90 * i + "deg)") + " translateZ(" + half + "px)";
      const x = i < 4 ? Math.sin(angle) : 0;
      const opacity = i < 4 ? Math.min(.47, Math.max(0, .11 + .17 * x + .13 * (1 - z))) : i === 4 ? .025 : .32;
      faces[i].el.style.setProperty("--bx-shade", opacity.toFixed(3));
      faces[i].el.style.setProperty("--bx-shine", (50 + x * 41).toFixed(2) + "%");
    }
    const span = Math.abs(cosY) * width + Math.abs(sinY) * depth;
    const z = Math.abs(sinY) * width + Math.abs(cosY) * depth;
    shadows.forEach((el, n) => {
      const frontX = (cosY * width * .5 * Math.sign(sinY) * -1 + sinY * depth * .5 * Math.sign(cosY));
      const dx = n ? frontX * .58 : width * .08;
      const dy = height * .5 * cosX + z * .5 * Math.abs(sinX) + height * .5 * height * .5 / distance * sinX + (n ? .014 : -.005) * height;
      el.style.transform = "translate(-50%,-50%) translate(" + dx + "px," + dy + "px)";
      el.style.width = (span * (n ? .63 : 1.24) + (n ? 0 : width * .3)) + "px";
    });
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h)
      return;
    const size = Math.min(w / 1.12, h / 1.48);
    width = size * .75;
    height = size;
    depth = size * D / H;
    distance = size * 4.1;
    faces.forEach(({ el, width, height }) => {
      el.style.width = (width * size / H + .35) + "px";
      el.style.height = (height * size / H + .35) + "px";
    });
    shadows.forEach((el, n) => {
      el.style.background = n ? "#25130970" : "#39260f38";
      el.style.height = (height * (n ? .062 : .127)) + "px";
      el.style.filter = "blur(" + (height * (n ? .019 : .05)) + "px)";
    });
    place();
  }

  function tick(t: number) {
    frame = 0;
    const dt = Math.min(.032, (t - prev) / 1000 || .016);
    prev = t;
    if (!stage.isConnected || drag)
      return;
    vy += (ty - ry) * dt * 206 - vy * dt * 22;
    ry += vy * dt;
    vx += (tx - rx) * dt * 206 - vx * dt * 22;
    rx += vx * dt;
    if (reduced.matches || Math.abs(ry - ty) + Math.abs(rx - tx) + Math.abs(vx) + Math.abs(vy) < .04) {
      ry = ty;
      rx = tx;
      vy = vx = 0;
    }
    else
      frame = requestAnimationFrame(tick);
    place();
  }

  function animate() {
    if (frame)
      cancelAnimationFrame(frame);
    prev = performance.now();
    if (reduced.matches)
      tick(prev);
    else
      frame = requestAnimationFrame(tick);
  }

  function turn(n = 1) {
    const turns = Math.round(ty / 90) + (n === -1 ? 1 : -1);
    ty = turns * 90 - (turns % 2 ? 8 : 25);
    tx = -14;
    animate();
  }
  stage.addEventListener("keydown", e => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      ty = Math.round(ty / 360) * 360 - 8;
      tx = e.key === "ArrowUp" ? 64 : -14;
      animate();
      return;
    }
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat)
        turn(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
  stage.addEventListener("pointerdown", e => {
    if (drag || e.button !== 0)
      return;
    stage.setPointerCapture(e.pointerId);
    if (frame)
      cancelAnimationFrame(frame);
    frame = 0;
    vx = vy = 0;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: rx, ay: ry, moved: false };
  });
  stage.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId)
      return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) < 4 && !drag.moved)
      return;
    drag.moved = true;
    ry = drag.ay + dx * 153 / width;
    rx = Math.max(-54, Math.min(64, drag.ax - dy * 108 / height));
    place();
  });
  function end(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId)
      return;
    const moved = drag.moved, delta = ry - drag.ay;
    drag = null;
    if (!moved && e.type === "pointerup") {
      turn();
      return;
    }
    // Snap the broad panels to a three-quarter view and keep both spines legible.
    if (e.type === "pointerup" && rx > 45 && Math.abs(delta) < 40) {
      tx = 64;
      ty = Math.round(ry / 360) * 360 - 8;
      animate();
      return;
    }
    const turns = Math.round((ry + 25 + Math.sign(delta) * Math.min(19, Math.abs(delta) * .48)) / 90);
    ty = turns * 90 - (turns % 2 ? 8 : 25);
    tx = -14;
    animate();
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    stage.addEventListener(event, end);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  return {
    update(opts: BoxPrint) {
      stage.setAttribute("aria-label", editionTitle(opts.design.title) + ". Drag or use the arrow keys to rotate the box.");
      decorate(opts);
      resize();
    },
    turn,
    art: () => faces[0].c,
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      stage.remove();
      for (const { c } of faces)
        c.width = c.height = 0;
      grain.width = grain.height = 0;
    },
  };
}
