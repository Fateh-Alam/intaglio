import { readPreference, writePreference } from "./storage";

// Presentation only. These never enter a project, a recipe or export pixels.
const defaults = {
  neutral: false,
  reduceMotion: false,
  firstLightSound: true,
  largerLessons: false,
  resumeLesson: false,
};
type Flag = keyof typeof defaults;
function key(name: Flag) {
  return name === "firstLightSound" ? "silvergrain:first-light:score" : "silvergrain:ui:" + name + ":1";
}
export function flag(name: Flag) {
  return readPreference(key(name), defaults[name], (value): value is boolean => typeof value === "boolean");
}
export function setFlag(name: Flag, enabled: boolean) {
  writePreference(key(name), enabled);
}
const tipsKey = "silvergrain:tooltips:1";
const tips = ["standard", "quick", "slow", "off"] as const;
export type Tips = (typeof tips)[number];
export function tooltipTiming() {
  return readPreference<Tips>(tipsKey, "standard", (value): value is Tips => tips.some(tip => tip === value));
}
export function setTooltipTiming(value: Tips) {
  writePreference(tipsKey, value);
}
