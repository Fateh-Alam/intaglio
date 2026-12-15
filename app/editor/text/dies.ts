import type { Cut, TitleLayer } from "./titleModel";

export const dies: Record<Cut, [number, number, number, number]> = {
  // width, printable width, printable height and type offset, in diameters
  none: [1, 1, 1, 0],
  seal: [1, 0.78, 0.29, 0.01],
  burst: [1, 0.61, 0.51, 0],
  flower: [1, 0.68, 0.44, 0],
  oval: [2, 1.57, 0.55, 0],
  ticket: [2.2, 1.65, 0.38, -0.1],
  tape: [3, 2.56, 0.71, 0],
  label: [2.5, 2.12, 0.68, 0],
  frame: [2.15, 1.9, 0.49, 0],
  heart: [1.08, 0.68, 0.48, -0.055],
  spark: [1, 0.35, 0.3, 0],
  sun: [1, 0.61, 0.46, 0],
  aperture: [1, 0.33, 0.18, 0.052],
  arrow: [2.2, 1.39, 0.46, 0],
  speech: [1.66, 1.29, 0.44, -0.102],
  postage: [1.6, 1.28, 0.67, 0],
};

function outline(cut: Cut, w: number) {
  const path = new Path2D();
  const x = w / 2;
  switch (cut) {
    case "burst":
    case "flower":
    case "sun": {
      const petals = cut === "flower" ? 9 : cut === "sun" ? 24 : 16;
      const step = Math.PI / petals;
      const inner = cut === "flower" ? 0.38 : cut === "sun" ? 0.367 : 0.384;
      path.moveTo(0, -inner);
      for (let i = 1; i < 2 * petals; i += 2) {
        const a = step * i;
        if (cut === "flower") {
          const l = a - step * 0.84,
            r = a + step * 0.84;
          path.bezierCurveTo(
            0.555 * Math.sin(l),
            -0.555 * Math.cos(l),
            0.555 * Math.sin(r),
            -0.555 * Math.cos(r),
            inner * Math.sin(a + step),
            -inner * Math.cos(a + step),
          );
        } else {
          path.lineTo(0.5 * Math.sin(a), -0.5 * Math.cos(a));
          path.lineTo(inner * Math.sin(a + step), -inner * Math.cos(a + step));
        }
      }
      break;
    }
    case "speech":
      return new Path2D(
        "M-.23 .282C-.41 .44 -.61 .492 -.69 .5Q-.55 .36 -.55 .25C-.97 .134 -.96 -.47 -.23 -.49C.29 -.54 .83 -.46 .83 -.124Q.86 .259 .35 .278Q.06 .301 -.23 .282Z",
      );
    case "postage":
      // Punched scallops, with uncut corners like the edge of a real stamp.
      path.moveTo(-x, -0.5);
      for (let side = 0; side < 4; side++) {
        const a = (side * Math.PI) / 2;
        const length = side % 2 ? 1 : w;
        const count = side % 2 ? 8 : 13;
        const normal = side % 2 ? x : 0.5;
        const toPoint = (u: number) =>
          [Math.cos(a) * u + Math.sin(a) * normal, Math.sin(a) * u - Math.cos(a) * normal] as const;
        for (let i = 0; i < count; i++) {
          const center = toPoint(((i + 0.5) / count - 0.5) * length);
          path.arc(...center, 0.036, a + Math.PI, a, true);
        }
        path.lineTo(...toPoint(length / 2));
      }
      break;
    case "heart":
      return new Path2D(
        "M0 -.32C.22 -.69 .65 -.42 .515 -.08Q.46 .12 0 .5Q-.46 .12 -.515 -.08C-.65 -.42 -.22 -.69 0 -.32Z",
      );
    case "spark":
      return new Path2D("M0 -.5Q.09 -.085 .5 0Q.09 .085 0 .5Q-.09 .085 -.5 0Q-.09 -.085 0 -.5Z");
    case "ticket":
      path.moveTo(-x, -0.5);
      path.lineTo(x, -0.5);
      path.arc(x, 0, 0.12, -Math.PI / 2, Math.PI / 2, true);
      path.lineTo(x, 0.5);
      path.lineTo(-x, 0.5);
      path.arc(-x, 0, 0.12, Math.PI / 2, -Math.PI / 2, true);
      break;
    case "arrow":
      return new Path2D("M-1.1 -.33H.52V-.5L1.1 0L.52 .5V.33H-1.1Z");
    case "tape":
      path.moveTo(-x, -0.5);
      for (let i = 0; i <= 22; i++) path.lineTo(x - (i % 2) * 0.047, -0.5 + i / 22);
      for (let i = 0; i <= 22; i++) path.lineTo(-x + (i % 2) * 0.047, 0.5 - i / 22);
      break;
    case "label":
    case "frame":
      path.roundRect(-x, -0.5, w, 1, cut === "frame" ? 0.045 : 0.13);
      break;
    default:
      path.ellipse(0, 0, x, 0.5, 0, 0, Math.PI * 2);
  }
  path.closePath();
  return path;
}

function curvedLabel(g: CanvasRenderingContext2D, text: string) {
  const letters = Array.from(text.toUpperCase()).slice(0, 48);
  g.save();
  g.font = "750 92px Inter";
  const step = Math.min(0.235, 2.72 / Math.max(1, letters.length));
  g.rotate((-step * (letters.length - 1)) / 2);
  for (const letter of letters) {
    g.save();
    g.translate(0, -0.34);
    g.scale(0.001, 0.001);
    g.fillText(letter, 0, 0, step * 312);
    g.restore();
    g.rotate(step);
  }
  g.restore();
}

/** Artwork in unit coordinates. Draw in document space even for a tiled export. */
export function drawDie(g: CanvasRenderingContext2D, layer: TitleLayer, diameter: number, color: string) {
  const cut = layer.cut ?? "none";
  const [w] = dies[cut];
  g.save();
  g.scale(diameter, diameter);
  const shape = outline(cut, w);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.save();
  g.shadowColor = "#261c2366";
  g.shadowBlur = diameter * 0.035;
  g.shadowOffsetY = diameter * 0.034;
  const edge = layer.border ?? 0.035;
  g.fillStyle = edge ? (layer.overrides.edge ?? "#fffaf0") : (layer.paper ?? "#ff612d");
  if (edge) {
    g.lineWidth = edge * 2;
    g.strokeStyle = g.fillStyle;
    g.stroke(shape);
    g.shadowColor = "transparent";
  }
  g.fill(shape);
  g.restore();
  g.fillStyle = layer.paper ?? "#ff612d";
  g.fill(shape);
  g.clip(shape);
  g.fillStyle = g.strokeStyle = color;
  g.lineWidth = 0.012;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  if (cut === "seal" || cut === "aperture") {
    g.beginPath();
    g.arc(0, 0, 0.45, 0, Math.PI * 2);
    g.stroke();
    curvedLabel(g, layer.rim ?? "SILVERGRAIN");
    if (cut === "seal") {
      g.lineWidth = 0.026;
      g.stroke(new Path2D("M-.143 .2Q0 .357 .143 .2"));
      g.beginPath();
      g.arc(-0.078, 0.179, 0.02, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 0.019;
      g.stroke(new Path2D("M.043 .171q.021 -.036 .057 0"));
    } else {
      g.translate(0, 0.052);
      for (let i = 0; i < 7; i++) {
        g.rotate((2 * Math.PI) / 7);
        g.fill(new Path2D("M-.06 -.194L.25 -.194Q.15 -.337 -.015 -.31L-.15 -.195Z"));
      }
    }
  } else if (cut === "frame") {
    for (let i = -5; i <= 5; i++)
      for (const y of [-0.465, 0.343]) {
        g.beginPath();
        g.roundRect(i * 0.189 - 0.055, y, 0.11, 0.122, 0.022);
        g.fill();
      }
  } else if (cut === "ticket") {
    g.setLineDash([0.023, 0.032]);
    for (const x of [-0.91, 0.91]) {
      g.beginPath();
      g.moveTo(x, -0.5);
      g.lineTo(x, 0.5);
      g.stroke();
    }
    g.scale(0.001, 0.001);
    g.font = "600 116px Inter";
    g.fillText(layer.rim ?? "ADMIT ONE", 0, 350, 1550);
  } else if (cut === "oval") {
    g.beginPath();
    g.ellipse(0, 0, 0.948, 0.447, 0, 0, Math.PI * 2);
    g.stroke();
    g.save();
    g.lineWidth = 0.006;
    g.beginPath();
    g.ellipse(0, 0, 0.92, 0.419, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  } else if (cut === "postage") {
    g.strokeRect(-0.704, -0.402, 1.408, 0.804);
  } else if (cut === "label") {
    g.beginPath();
    g.roundRect(-1.19, -0.44, 2.38, 0.88, 0.082);
    g.stroke();
  }
  g.restore();
}

export function laminate(g: CanvasRenderingContext2D, cut: Cut, diameter: number) {
  g.save();
  g.scale(diameter, diameter);
  const shine = g.createLinearGradient(-0.38, -0.51, 0.18, 0.5);
  shine.addColorStop(0, "#ffffff56");
  shine.addColorStop(0.34, "#ffffff0c");
  shine.addColorStop(0.35, "#ffffff00");
  shine.addColorStop(0.84, "#00000008");
  shine.addColorStop(1, "#00000025");
  g.fillStyle = shine;
  g.fill(outline(cut, dies[cut][0]));
  g.restore();
}
