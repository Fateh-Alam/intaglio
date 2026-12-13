/** A slider uses the same units for its readout and its editable value. */
export interface SliderDisplay {
  scale?: number;
  prefix?: string;
  suffix?: string;
  inputUnit?: string;
  signed?: boolean;
  minDigits?: number;
  digits?: number;
}

export const PERCENT: SliderDisplay = { scale: 100, suffix: "%" };
export const EV: SliderDisplay = { inputUnit: "EV", signed: true, minDigits: 2, digits: 3 };
export const ANGLE: SliderDisplay = { suffix: "°" };

export function defaultDisplay(min: number, max: number): SliderDisplay {
  const span = Math.max(Math.abs(min), Math.abs(max));
  if (span <= 1.0001) return { scale: 100, signed: min < 0 };
  if (span >= 20) return { signed: min < 0 };
  return { signed: min < 0, minDigits: 2, digits: 3 };
}

export function formatSliderValue(value: number, display: SliderDisplay): string {
  const { scale = 1, prefix = "", suffix = "", signed, minDigits = 0, digits = 2 } = display;
  const scaled = value * scale;
  // Retain a visible first significant digit even after a very small trim.
  const precision = scaled !== 0 && Math.abs(scaled) < 1
    ? Math.max(digits, Math.min(6, -Math.floor(Math.log10(Math.abs(scaled)))))
    : digits;
  const shown = Number(scaled.toFixed(precision));
  const text = String(shown);
  const padded = (text.split(".")[1]?.length ?? 0) < minDigits ? shown.toFixed(minDigits) : text;
  return prefix + (signed && shown > 0 ? "+" : "") + padded + suffix;
}

/** Accept pasted typographic minus signs and decimal commas. Never turn a
 * malformed value into a different valid edit by stripping arbitrary text. */
export function parseSliderValue(input: string, display: SliderDisplay): number | null {
  const { scale = 1, prefix, suffix } = display;
  let text = input.trim().replace(/^−/, "-");
  if (prefix && text.startsWith(prefix)) text = text.slice(prefix.length).trimStart();
  const unit = display.inputUnit || suffix?.trim() || (scale === 100 ? "%" : "");
  if (unit && text.toLowerCase().endsWith(unit.toLowerCase())) text = text.slice(0, -unit.length).trimEnd();
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(text)) return null;
  const result = Number(text.replace(",", ".")) / scale;
  return Number.isFinite(result) ? result : null;
}

export function sliderNudge(
  value: number, step: number, { key, altKey, shiftKey }: Pick<KeyboardEvent, "key" | "altKey" | "shiftKey">,
): number | null {
  let direction: number;
  switch (key) {
    case "ArrowRight": case "ArrowUp": direction = 1; break;
    case "ArrowLeft": case "ArrowDown": direction = -1; break;
    case "PageUp": direction = 10; break;
    case "PageDown": direction = -10; break;
    default: return null;
  }
  const increment = direction * step * (altKey ? 0.1 : shiftKey ? 10 : 1);
  // Repeated opposing key presses must land exactly back on zero.
  return Number((value + increment).toFixed(12));
}

/** Give short thumb movements near the default extra travel. Blend back
 * into direct tracking at 20px, with no discontinuity or dead zone.
 * A click on the track and an explicit Alt drag always stay linear. */
export function sliderDrag(
  deltaX: number, width: number, start: number, neutral: number, range: number, thumb: boolean, fine: boolean,
): number {
  if (width <= 0) return start;
  const fraction = deltaX / width;
  if (fine) return start + fraction * range * 0.1;
  if (!thumb) return start + fraction * range;
  const proximity = Math.max(0, 1 - Math.abs(start - neutral) / (range * 0.1));
  const remaining = Math.max(0, 1 - Math.abs(deltaX) / Math.min(20, width * 0.15));
  const gain = 1 - 0.7 * proximity * remaining ** 2;
  return start + fraction * range * gain;
}
