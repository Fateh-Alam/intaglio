import { useEffect, useState } from "react";
import { byId } from "./reference";

const key = "silvergrain.guide.v1";
interface Progress { last: string; saved: string[]; done: string[] }
const blank: Progress = { last: "", saved: [], done: [] };
let temporary = blank;
let unavailable = false;

function read() {
  if (unavailable) return temporary;
  try {
    const value = localStorage.getItem(key);
    if (!value) return blank;
    const data = JSON.parse(value);
    const ids = (list: unknown) => Array.isArray(list) ? [...new Set<string>(list.filter(id => byId.has(id)))] : [];
    return { last: typeof data?.last === "string" ? data.last : "", done: ids(data?.done), saved: ids(data?.saved) };
  } catch { return temporary; }
}

function write(data: Progress) {
  temporary = data;
  try { localStorage.setItem(key, JSON.stringify(data)); return true; }
  catch { unavailable = true; return false; }
}

export function previousLesson() {
  return read().last || "first-edit";
}

export function rememberLesson(last: string) {
  write({ ...read(), last });
}

export function finishLesson(id: string) {
  const data = read();
  if (!data.done.includes(id)) write({ ...data, done: [...data.done, id] });
}

export function useProgress() {
  const [data, setData] = useState(blank);
  const [temporaryOnly, setTemporaryOnly] = useState(false);
  useEffect(() => {
    const refresh = () => setData(read());
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  function update(changes: Partial<Progress>) {
    const next = { ...data, ...changes };
    setTemporaryOnly(!write(next));
    setData(next);
  }
  function toggle(field: "saved" | "done", id: string) {
    const list = data[field];
    update({ [field]: list.includes(id) ? list.filter(k => k !== id) : [...list, id] });
  }
  return { ...data, temporaryOnly, toggle, remember: (last: string) => update({ last }) };
}
