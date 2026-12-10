import { openSeal, type Keepsake } from "../../editor/onboarding/keepsake";
import { projectKeepsake } from "./keepsakeFilm";
import outline from "./edgeprint.json";

const invitation = "Someone left you a roll with six missing edge numbers. Set the counter and wind one digit onto each frame, or type your keepsake code.";

const labNotes = [
  "One frame caught. The sprockets would like another.",
  "Two edge numbers filed. The lab rat has initialled the paperwork.",
  "Half a roll. Still safe to rewind.",
  "Four in the can. The safelight is on.",
  "Five frames wound. The last one goes straight into the developer.",
];

export function openDarkSlide(trigger: HTMLElement, sealUrl: string) {
  if (document.querySelector(".ds-room[open]")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "ds-room";
  dialog.setAttribute("aria-labelledby", "ds-title");
  dialog.innerHTML = `
    <header class="ds-head"><span><svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${outline.mark}"/></svg> Silvergrain</span><button type="button" data-close aria-label="Close keepsake">Close ×</button></header>
    <section class="ds-lock">
      <div class="ds-lock-copy"><h2 id="ds-title" tabindex="-1">A roll for one.</h2><p>${invitation}</p></div>
      <div class="ds-negative" role="group" aria-label="Six film frames"></div>
      <div class="ds-machine">
        <div class="ds-counter"><span class="ds-frame-id"></span><div class="ds-wheel">
          <button type="button" data-bump="-1" aria-label="Decrease counter">−</button>
          <output class="ds-digit" aria-label="Counter digit">0</output>
          <button type="button" data-bump="1" aria-label="Increase counter">+</button>
        </div></div>
        <div class="ds-feed"><button type="button" class="ds-primary" data-wind>Wind frame →</button><button class="ds-keypad-toggle" type="button" data-keypad aria-expanded="false">Use the keypad</button></div>
      </div>
      <label class="ds-keypad" hidden>Six-digit code<input type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="6" /></label>
      <div class="ds-lab"><p class="ds-status" role="status">A note from the lab rat. Leading zeroes count.</p><button type="button" data-rewind>Rewind roll</button></div>
    </section>
    <section class="ds-projection" hidden aria-label="Keepsake projection"><div class="ds-perfs" aria-hidden="true"></div><div class="ds-leader" aria-hidden="true"></div><canvas aria-hidden="true"></canvas><button type="button" data-skip>Read the letter →</button></section>
    <section class="ds-letter" hidden><article><svg class="ds-paper-edge" viewBox="0 0 100 100" aria-hidden="true"><path d="${outline.mark}" fill-rule="evenodd" fill="#fff8ed" transform="translate(0 2)"/><path d="${outline.mark}" fill-rule="evenodd" fill="#d8cdbd" stroke="#bfb19f" stroke-width=".65"/></svg><h2 tabindex="-1">For you.<i class="ds-baseline" aria-hidden="true"></i></h2><div class="ds-dedication"></div><div class="ds-original"></div></article>
      <div class="ds-letter-actions"><button type="button" data-replay>Replay the reveal ↺</button><button type="button" data-close>Close the roll</button></div></section>`;
  document.body.append(dialog);
  const element = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const strip = element(".ds-negative"), status = element(".ds-status");
  const keypad = element<HTMLInputElement>(".ds-keypad input"), wind = element<HTMLButtonElement>("[data-wind]");
  const lock = element(".ds-lock"), projection = element(".ds-projection"), letter = element(".ds-letter");
  const title = element<HTMLHeadingElement>(".ds-letter h2");
  const digits: (number | null)[] = Array(6).fill(null);
  let active = 0, counter = 0, pending = false;
  let gift: Keepsake | null = null, endFilm: (() => void) | undefined;
  let storedBytes: ArrayBuffer | undefined;
  const controller = new AbortController();
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  for (let i = 0; i < digits.length; i++) {
    const frame = document.createElement("button"); frame.type = "button"; frame.dataset.frame = String(i);
    frame.innerHTML = `<small>0${i + 1}</small><b>·</b>`; strip.append(frame);
  }
  function paint() {
    strip.querySelectorAll("button").forEach((frame, i) => {
      frame.setAttribute("aria-pressed", String(i === active));
      frame.setAttribute("aria-label", `Frame ${i + 1}, ${digits[i] == null ? "blank" : "digit " + digits[i]}`);
      frame.toggleAttribute("data-ink", digits[i] != null);
      frame.querySelector("b")!.textContent = digits[i]?.toString() ?? "·";
    });
    element(".ds-frame-id").textContent = "Frame 0" + (active + 1) + " / 06";
    element(".ds-digit").textContent = String(counter);
    wind.textContent = pending ? "In the developer…" : digits.every((n, i) => n != null || i === active) ? "Develop roll →" : "Wind frame →";
    wind.disabled = pending; keypad.readOnly = pending;
  }
  function close() { dialog.close(); }
  dialog.addEventListener("close", () => {
    endFilm?.(); controller.abort(); digits.fill(null); gift = null; storedBytes = undefined;
    dialog.remove(); trigger.focus({ preventScroll: true });
  }, { once: true });
  function readLetter() {
    endFilm?.(); endFilm = undefined;
    lock.hidden = true; projection.hidden = true; letter.hidden = false; letter.inert = false;
    dialog.dataset.scene = "letter"; dialog.scrollTop = 0;
    title.id = "ds-letter-title"; dialog.setAttribute("aria-labelledby", title.id); title.focus({ preventScroll: true });
  }
  function runFilm() {
    endFilm?.();
    if (preference.matches) { readLetter(); return; }
    lock.hidden = true; letter.hidden = false; letter.inert = true;
    dialog.style.setProperty("--ds-print", "0");
    dialog.style.setProperty("--ds-ink-density", "0");
    dialog.style.setProperty("--ds-body-density", "0");
    projection.hidden = false; dialog.dataset.scene = "film";
    dialog.setAttribute("aria-label", "Your keepsake is developing"); dialog.removeAttribute("aria-labelledby"); dialog.scrollTop = 0;
    element("[data-skip]").focus({ preventScroll: true });
    endFilm = projectKeepsake(element<HTMLCanvasElement>("canvas"), title, readLetter);
  }
  preference.addEventListener("change", () => { if (preference.matches && !projection.hidden) readLetter(); }, { signal: controller.signal });
  function paragraphs(target: HTMLElement, lines: string[]) {
    target.replaceChildren();
    for (const line of lines) { const p = document.createElement("p"); p.textContent = line; target.append(p); }
  }
  async function develop() {
    if (pending || digits.includes(null)) return;
    pending = true; status.textContent = "In the developer…"; paint();
    try {
      if (!storedBytes) {
        const response = await fetch(sealUrl, { signal: controller.signal });
        if (!response.ok) throw Error("roll unavailable");
        const bytes = await response.arrayBuffer();
        if (new TextDecoder().decode(bytes.slice(0, 4)) !== "SGK1") throw Error("roll unavailable");
        storedBytes = bytes;
      }
      const opened = await openSeal(storedBytes, digits.join(""));
      if (!dialog.open) return;
      if (!opened) {
        status.textContent = "Blank negative. Pick a frame to change its digit, then develop the roll again.";
        return;
      }
      gift = opened;
      const leader = element(".ds-leader");
      leader.replaceChildren(...digits.map(digit => { const cell = document.createElement("span"); cell.textContent = String(digit); return cell; }));
      paragraphs(element(".ds-dedication"), gift.dedication ?? []);
      const original = element(".ds-original");
      paragraphs(original, [...gift.lines, ...(gift.closing ? [gift.closing] : [])]);
      if (gift.photo) {
        const image = document.createElement("img"); image.alt = "The photograph from your keepsake";
        image.src = "data:image/" + (gift.photo.startsWith("iVBOR") ? "png" : "jpeg") + ";base64," + gift.photo;
        original.append(image);
      }
      runFilm();
    } catch {
      if (dialog.open) status.textContent = "The film didn’t load. Open the connection and try developing the roll again.";
    } finally { pending = false; if (dialog.open) paint(); }
  }
  function windFrame() {
    if (pending) return;
    digits[active] = counter;
    const next = digits.findIndex((n, i) => i > active && n == null);
    const empty = next >= 0 ? next : digits.indexOf(null);
    if (empty >= 0) {
      active = empty; counter = 0;
      const wound = digits.filter(digit => digit != null).length;
      status.textContent = labNotes[wound - 1];
    }
    paint();
    if (empty < 0) void develop();
  }
  function bump(by: number) {
    counter = (counter + by + 10) % 10;
    if (digits[active] != null) digits[active] = counter;
    keypad.value = ""; paint();
  }
  dialog.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button.hasAttribute("data-close")) { close(); return; }
    if (button.hasAttribute("data-skip")) { readLetter(); return; }
    if (button.hasAttribute("data-replay")) { runFilm(); return; }
    if (pending || gift) return;
    if (button.dataset.frame != null) { active = Number(button.dataset.frame); counter = digits[active] ?? 0; paint(); }
    if (button.dataset.bump) bump(Number(button.dataset.bump));
    if (button.hasAttribute("data-wind")) windFrame();
    if (button.hasAttribute("data-rewind")) { digits.fill(null); active = counter = 0; keypad.value = ""; status.textContent = "Fresh roll. Frame one is yours."; paint(); }
    if (button.hasAttribute("data-keypad")) {
      const label = element(".ds-keypad"); label.hidden = !label.hidden;
      button.setAttribute("aria-expanded", String(!label.hidden));
      if (!label.hidden) { keypad.value = digits.slice(0, digits.indexOf(null) < 0 ? 6 : digits.indexOf(null)).join(""); keypad.focus(); }
    }
  });
  keypad.addEventListener("input", () => {
    if (pending || gift) return;
    const text = keypad.value.replace(/[^0-9]/g, "").slice(0, 6); keypad.value = text;
    digits.forEach((_, i) => { digits[i] = i < text.length ? Number(text[i]) : null; });
    active = Math.min(text.length, 5); counter = digits[active] ?? 0; paint();
    if (text.length === 6) void develop();
  });
  dialog.addEventListener("keydown", event => {
    if (pending || gift || event.target === keypad || event.altKey || event.metaKey || event.ctrlKey) return;
    if (/^[0-9]$/.test(event.key)) { event.preventDefault(); counter = Number(event.key); windFrame(); }
    else if (["ArrowUp", "ArrowDown"].includes(event.key)) { event.preventDefault(); bump(event.key === "ArrowUp" ? 1 : -1); }
    else if (event.key === "Backspace") {
      event.preventDefault();
      if (digits[active] == null && active > 0) active--;
      counter = digits[active] ?? 0; digits[active] = null; paint();
    }
  });
  paint(); dialog.showModal(); element("#ds-title").focus();
  const type = getComputedStyle(title);
  void document.fonts.load(type.fontStyle + " 95px " + type.fontFamily).catch(() => {});
}
