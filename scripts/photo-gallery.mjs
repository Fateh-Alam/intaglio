// node scripts/photo-gallery.mjs /absolute/path/to/trial /absolute/output [/absolute/baseline]
// Open the resulting index.html locally. No server, installer or framework required.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, isAbsolute } from "node:path";

const args = process.argv.slice(2);
if (![2, 3].includes(args.length) || !args.every(isAbsolute)) {
  throw Error("Usage: node scripts/photo-gallery.mjs TRIAL OUTPUT [BASELINE] (absolute paths)");
}
const [trial, output, baseline] = args;
const load = dir => JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
const { rows, photos } = load(trial);
if (!rows.length || !photos.length) throw Error("No finished photo trials.");
const previous = baseline && load(baseline);
const oldRows = new Map(previous?.rows.map(row => [row.id, row]));
if (existsSync(output) && readdirSync(output).length) throw Error("Choose a new or empty gallery folder.");
mkdirSync(join(output, "proofs"), { recursive: true });

// Match the actual trial and its settings. Frame numbers vary between runs.
// The old light curve and overlay probes did not exercise the intended inputs.
const matches = rows.map(row => {
  if (row.id === "extra.lightCurve" || row.id.startsWith("second.") || row.group === "Double Exposure") return;
  const old = oldRows.get(row.id);
  if (old && row.group === old.group && JSON.stringify(row.values) === JSON.stringify(old.values)) return old;
});
const files = new Map();
function collect(dir, index, photo, needed) {
  const frames = {}, metrics = {};
  for (const row of needed) {
    if (!row) continue;
    const values = photo.metrics[row.id];
    if (!values || values.length !== row.values.length || row.refs.length !== row.values.length) {
      throw Error("Missing measurements for " + photo.name + " / " + row.id);
    }
    metrics[row.id] = values;
    for (const id of row.refs) {
      if (!Number.isSafeInteger(id) || !photo.frames[id]?.gl) {
        throw Error("Unfinished frame " + id + " in " + photo.name);
      }
      if (frames[id]) continue;
      const webp = readFileSync(join(dir, "proof" + index, id + ".webp"));
      if (webp.toString("ascii", 8, 12) !== "WEBP") throw Error("Invalid WebP " + id);
      const key = createHash("sha256").update(webp).digest("hex");
      if (!files.has(key)) {
        const name = files.size + ".webp";
        writeFileSync(join(output, "proofs", name), webp, { flag: "wx" });
        files.set(key, name);
      }
      const { gl, gpu } = photo.frames[id];
      frames[id] = { file: files.get(key), gl, gpu };
    }
  }
  return { frames, metrics };
}
const album = photos.map(({ name, width, height }, i) => {
  const j = previous?.photos.findIndex(p => p.name === name && p.width === width && p.height === height);
  return {
    name, width, height, current: collect(trial, i, photos[i], rows),
    earlier: j >= 0 && matches.some(Boolean) ? collect(baseline, j, previous.photos[j], matches) : null,
  };
});
const data = JSON.stringify({
  rows: rows.map((row, index) => ({ ...row, earlier: matches[index]?.refs })),
  album,
}).replaceAll("<", "\\u003c");

// Browser code is embedded to keep file:// navigation independent of fetch and CORS.
function review({ rows, album }) {
  const byId = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const decimal = x => x == null ? "—" : x.toFixed(2);
  const percent = x => x == null ? "—" : decimal(x * 100) + "%";
  const title = row => row.label
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/^./, s => s.toUpperCase());
  function caption(row, i) {
    const v = row.values[i];
    if (typeof v === "string") return v[0].toUpperCase() + v.slice(1);
    const display = ["Film stocks", "Recipes"].includes(row.group) ?
      Math.round(v * 100) + "%" : String(+v.toFixed(4));
    return (i === 0 ? "Reference · " : "") + display;
  }
  const engines = ["Metal", "WebGPU", "WebGL"];
  let engine = 0, early = false, sample = Math.max(0, album.findIndex(p => p.name === "Firebird"));
  let index = Math.max(0, rows.findIndex(r => r.group === "Film stocks" && r.label === "Press 400"));
  let visible = [], selected = 1;
  const search = byId("search"), group = byId("group"), list = byId("list"), dialog = byId("viewer");
  const current = () => early ? album[sample].earlier : album[sample].current;
  const ids = () => early ? rows[index].earlier : rows[index].refs;
  const active = (node, on) => node.setAttribute("aria-pressed", String(on));

  // Every WebP is a three-up contact print. Frame.gpu must exist before
  // showing the middle third, which can otherwise contain a WebGL fallback.
  function picture(frame, panel, alt) {
    const wrap = el("span", undefined, "crop");
    const img = el("img");
    img.alt = alt;
    img.draggable = false;
    img.src = "proofs/" + frame.file;
    img.style.left = -100 * panel + "%";
    wrap.append(img);
    return wrap;
  }
  function metric(parent, label, value) {
    const line = el("span", label, "reading");
    line.append(el("strong", value));
    parent.append(line);
  }
  const buttons = rows.map((row, i) => {
    const btn = el("button", title(row));
    btn.onclick = () => choose(i);
    return btn;
  });
  for (const category of new Set(rows.map(row => row.group))) group.add(new Option(category, category));
  const photoButtons = album.map((p, i) => {
    const btn = el("button", p.name);
    const thumbnail = picture(p.current.frames[rows[0].refs[0]], 0, "");
    thumbnail.style.aspectRatio = p.width / p.height;
    btn.prepend(thumbnail);
    btn.onclick = () => { sample = i; render(); };
    byId("photos").append(btn);
    return btn;
  });
  const engineButtons = engines.map((name, i) => {
    const btn = el("button", name);
    btn.onclick = () => { engine = i; render(); };
    byId("engines").append(btn);
    return btn;
  });
  function filter() {
    const tokens = search.value.toLowerCase().trim().split(/\s+/);
    visible = [];
    list.replaceChildren();
    let last;
    rows.forEach((row, i) => {
      if (group.value && group.value !== row.group) return;
      const text = [row.id, title(row), row.group, row.label].join(" ").toLowerCase();
      if (!tokens.every(token => text.includes(token))) return;
      if (last !== row.group) list.append(el("h3", last = row.group));
      list.append(buttons[i]);
      visible.push(i);
    });
    byId("count").textContent = visible.length.toLocaleString() + " of " + rows.length.toLocaleString() + " trials";
    if (!visible.includes(index) && visible.length) index = visible[0];
    byId("blank").hidden = !!visible.length;
    byId("sheet").hidden = !visible.length;
    if (visible.length) render(true);
  }
  function choose(i) {
    if (i === undefined) return;
    index = i;
    render(true);
  }
  function step(delta) {
    if (visible.length) choose(visible[(visible.indexOf(index) + delta + visible.length) % visible.length]);
  }
  function render(scroll = false) {
    const row = rows[index], p = album[sample];
    const previous = !!(row.earlier && p.earlier);
    if (!previous) early = false;
    byId("versions").hidden = !previous;
    byId("single").hidden = previous || !p.earlier;
    active(byId("earlier"), early);
    active(byId("current"), !early);
    const run = current(), refs = ids(), metrics = run.metrics[row.id];
    const hasGPU = refs.every(id => run.frames[id].gpu);
    if (!hasGPU && engine === 1) engine = 0;
    engineButtons[1].disabled = !hasGPU;
    byId("missing").hidden = hasGPU;
    engineButtons.forEach((btn, i) => active(btn, engine === i));
    photoButtons.forEach((btn, i) => active(btn, i === sample));
    const old = list.querySelector("[aria-current]");
    if (old) old.removeAttribute("aria-current");
    buttons[index].setAttribute("aria-current", "true");
    if (scroll) {
      const rect = buttons[index].getBoundingClientRect(), box = list.getBoundingClientRect();
      if (rect.left < box.left || rect.right > box.right) list.scrollLeft += rect.left - box.left - box.width / 4;
      if (rect.top < box.top || rect.bottom > box.bottom) list.scrollTop += rect.top - box.top - box.height / 2;
    }
    byId("position").textContent = (visible.indexOf(index) + 1).toLocaleString() + " / " + visible.length.toLocaleString();
    byId("category").textContent = row.group;
    byId("name").textContent = title(row);
    byId("size").textContent = p.name + " · " + p.width + " × " + p.height + " px";
    const grid = byId("proofs");
    grid.replaceChildren();
    grid.dataset.columns = Math.min(4, refs.length);
    grid.style.setProperty("--cols", grid.dataset.columns);
    document.documentElement.style.setProperty("--ratio", p.width / p.height);
    refs.forEach((id, i) => {
      const frame = run.frames[id];
      const card = el("article");
      const button = el("button");
      const label = caption(row, i);
      button.setAttribute("aria-label", "Inspect " + label + " in " + engines[engine]);
      button.append(picture(frame, engine, p.name + " · " + label));
      button.onclick = () => inspect(i || refs.length - 1);
      card.append(button, el("h3", label));
      metric(card, "Metal vs ref.", decimal(metrics[i].mean));
      metric(card, "WebGPU vs Metal", decimal(frame.gpu?.mean));
      metric(card, "WebGL vs Metal", decimal(frame.gl.mean));
      grid.append(card);
    });
    const overlay = album[(sample + album.length - 1) % album.length].name;
    byId("versionNote").textContent = early ? "Earlier engine" : row.group === "Double Exposure"
      ? "Current engine · " + overlay + " over " + p.name : "Current engine";
  }
  function inspect(i) {
    selected = i;
    const row = rows[index], p = album[sample], run = current(), refs = ids();
    const label = caption(row, i), frame = run.frames[refs[i]], metrics = run.metrics[row.id][i];
    byId("detail").textContent = title(row) + " · " + label;
    byId("context").textContent = p.name + " · " + engines[engine] + " · " + (early ? "Earlier" : "Current");
    const earlier = !early && row.earlier && p.earlier?.frames[row.earlier[i]];
    const available = !!earlier && (engine !== 1 || !!earlier.gpu);
    byId("compareChoice").hidden = !available;
    const compareEarlier = available && byId("compareEarlier").checked;
    const left = compareEarlier ? earlier : run.frames[refs[0]];
    const leftLabel = compareEarlier ? "Earlier · " + label : "Reference";
    byId("split").replaceChildren(picture(frame, engine, label), picture(left, engine, leftLabel));
    byId("leftLabel").textContent = leftLabel;
    byId("wipe").setAttribute("aria-label", compareEarlier ? "Reveal the earlier engine" : "Reveal reference");
    byId("value").textContent = compareEarlier ? "Current · " + label : label;
    const numbers = byId("numbers");
    numbers.replaceChildren();
    metric(numbers, "Metal vs ref. · mean / peak", decimal(metrics.mean) + " / " + metrics.peak);
    metric(numbers, "Metal mean brightness", decimal(metrics.luma));
    metric(numbers, "Nearly black / white", percent(metrics.black) + " / " + percent(metrics.white));
    for (const [name, diff] of [["WebGPU", frame.gpu], ["WebGL", frame.gl]]) {
      metric(numbers, name + " vs Metal · mean / peak", diff ? decimal(diff.mean) + " / " + diff.peak : "Unavailable");
      if (diff) metric(numbers, name + " · differences above 4", percent(diff.outside));
    }
    const values = byId("values");
    values.replaceChildren();
    refs.slice(1).forEach((_, k) => {
      const btn = el("button", caption(row, k + 1));
      active(btn, k + 1 === i);
      btn.onclick = () => inspect(k + 1);
      values.append(btn);
    });
    if (!dialog.open) dialog.showModal();
  }
  function reset() { search.value = ""; group.value = ""; filter(); }
  search.oninput = group.onchange = filter;
  byId("reset").onclick = byId("clear").onclick = reset;
  byId("prev").onclick = () => step(-1);
  byId("next").onclick = () => step(1);
  byId("earlier").onclick = () => { early = true; render(); };
  byId("current").onclick = () => { early = false; render(); };
  byId("compareEarlier").onchange = () => inspect(selected);
  byId("close").onclick = () => dialog.close();
  const wipe = byId("wipe"), split = byId("split");
  wipe.oninput = () => split.style.setProperty("--cut", wipe.value + "%");
  function reveal(event) {
    const box = split.getBoundingClientRect();
    wipe.value = (event.clientX - box.left) / box.width * 100;
    wipe.oninput();
  }
  split.onpointerdown = event => {
    if (event.button || !event.isPrimary) return;
    split.setPointerCapture(event.pointerId);
    reveal(event);
  };
  split.onpointermove = event => { if (split.hasPointerCapture(event.pointerId)) reveal(event); };
  matchMedia("(max-width: 800px)").addEventListener("change", () => {
    if (visible.length) render(true);
  });
  document.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const key = event.key;
    if (dialog.open) {
      if (event.target !== byId("wipe") && ["ArrowLeft", "ArrowRight"].includes(key)) {
        const n = ids().length - 1;
        inspect(1 + (selected - 1 + n + (key === "ArrowLeft" ? -1 : 1)) % n);
        event.preventDefault();
      }
      return;
    }
    if (event.target === search) {
      if (key === "Enter" && visible.length) { search.blur(); choose(index); }
      if (key === "Escape") { reset(); search.blur(); }
      return;
    }
    if (event.target === group) return;
    if (key === "/") { event.preventDefault(); search.focus(); search.select(); }
    if (key === "ArrowRight" || key === "ArrowLeft") {
      event.preventDefault();
      step(key === "ArrowRight" ? 1 : -1);
    }
    if (visible.length && key.toLowerCase() === "b" && !byId("versions").hidden) { early = !early; render(); }
    if (/^[1-9]$/.test(key) && album[+key - 1]) photoButtons[+key - 1].click();
  });
  filter();
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>Silvergrain · Photo proofs</title>
<style>
*{box-sizing:border-box}
:root{--paper:#efe8dc;--silver:#bfbfbe;--ink:#111112;--line:#343435;--accent:#e1a47e;--mono:ui-monospace,SFMono-Regular,Consolas,monospace}
[hidden]{display:none!important}
body{background:var(--ink);color:var(--paper);margin:0;font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
button,input,select{font:inherit;color:inherit;max-width:100%;border:0;background:transparent;margin:0}
button{cursor:pointer;padding:0}
button:hover:not(:disabled){color:white;background:#313134}
button:disabled{cursor:not-allowed;color:#888}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
h1,h2,h3,p{margin:0;font-weight:500}
h1,h2{font-family:Georgia,"Times New Roman",serif;letter-spacing:-.035em;overflow-wrap:anywhere;line-height:1.04}
h1{font-size:clamp(36px,4.5vw,62px)}
h2{font-size:32px}
h3{font-size:15px}
small,aside h3,#category,#context,#size,#count,#position,#versionNote{font:11px/1.4 var(--mono);letter-spacing:.035em;color:var(--silver)}
aside h3,#category{color:var(--accent);text-transform:uppercase;letter-spacing:.1em}
aside{background:#171718;border-right:1px solid var(--line);position:fixed;inset:0 auto 0 0;width:264px;display:flex;flex-direction:column}
header{padding:24px 18px 15px}
.brand{display:flex;align-items:center;gap:9px;font-size:20px;font-weight:600;letter-spacing:-.7px;margin-bottom:22px}
.brand svg{color:var(--accent)}
.brand small{font-size:11px;margin-left:auto;letter-spacing:0}
input[type=search],select{width:100%;padding:9px 10px;background:var(--ink);border:1px solid var(--line);border-radius:5px}
input[type=search]::placeholder{color:#aaa}
select{margin:8px 0 12px}
.row,nav,.segments{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.row{justify-content:space-between}
#reset{font-size:12px;color:var(--silver);text-decoration:underline;text-underline-offset:3px}
#list{border-block:1px solid var(--line);flex:1;overflow:auto;padding:0 10px 10px;scrollbar-width:thin;overscroll-behavior:contain}
aside h3{margin:20px 10px 8px}
#list button{width:100%;text-align:left;padding:7px 10px;display:block;color:#cececc;border-radius:4px;font-size:13px;overflow-wrap:anywhere}
#list [aria-current=true]{background:#382b25;color:#ffcea9;box-shadow:inset 2px 0 var(--accent)}
aside footer{font-size:12px;color:#b9b8b7;padding:14px 18px}
main{margin-left:264px;padding:24px clamp(22px,3.6vw,68px) 42px;max-width:1560px}
.top{padding-bottom:20px;border-bottom:1px solid var(--line)}
#photos{display:flex;gap:6px}
#photos button{display:flex;align-items:center;gap:8px;border:1px solid transparent;padding:4px 10px 4px 4px;border-radius:5px;color:var(--silver);font-size:13px}
#photos button[aria-pressed=true]{border-color:#746052;color:var(--paper);background:#302923}
.crop{width:100%;display:block;position:relative;overflow:hidden;aspect-ratio:var(--ratio);background:#202020}
.crop img{position:absolute;top:0;width:300%;height:100%;display:block}
#photos .crop{height:30px;width:auto;border-radius:2px}

nav button,#close{width:36px;height:36px;display:grid;place-items:center;border:1px solid #444;border-radius:50%;font-size:20px}
#position{margin-right:5px}
#sheet{padding-top:24px}
#category{margin-bottom:5px}
.tools{margin:20px 0}
.segments{background:#202022;padding:3px;border-radius:6px;gap:2px;max-width:100%}
.segments button{padding:7px 13px;border-radius:4px;color:#bdbdbc;font-size:13px}
.segments [aria-pressed=true]{background:#424244;color:white;box-shadow:0 1px 4px #0004}
#versions [aria-pressed=true],#values [aria-pressed=true]{background:var(--paper);color:#1c1a19}
#versions button:hover,#values button:hover{background:#cfc9be;color:black}
#single,#missing{font-size:12px;color:var(--accent)}
#missing{margin:-5px 0 15px}
#proofs{display:grid;gap:20px 14px;grid-template-columns:repeat(var(--cols),minmax(0,1fr))}
article button{display:grid;place-items:center;width:100%;background:#0b0b0c;cursor:zoom-in}
article .crop{max-width:calc(47vh * var(--ratio))}
article button:hover .crop{outline:1px solid var(--accent)}
article h3{margin:10px 0 6px}
.reading{display:flex;align-items:baseline;justify-content:space-between;gap:4px;flex-wrap:wrap;color:var(--silver);font-size:12px;line-height:1.8}
.reading strong{font:12px var(--mono);font-weight:400;color:var(--paper)}
article .reading:first-of-type{color:var(--accent)}
article .reading:first-of-type strong{color:inherit}
.notes{border-top:1px solid var(--line);margin-top:22px;padding-top:14px}
.notes,.notes p,dialog p,#blank{font-size:13px;color:var(--silver);max-width:78ch;line-height:1.6}
.notes summary{cursor:pointer;color:var(--paper)}
.notes p{margin:8px 0}
#blank{padding:50px 0}
#clear{color:var(--accent);text-decoration:underline;padding-top:8px}
dialog{border:1px solid #454545;background:#171718;color:inherit;padding:22px;border-radius:8px;width:min(900px,95vw);max-height:92dvh}
dialog::backdrop{background:#050505df}
dialog .row:first-child{flex-wrap:nowrap;margin-bottom:18px}
#close{flex-shrink:0}
#context{margin-bottom:5px}
.compare{display:grid;grid-template-columns:1.45fr 1fr;align-items:center;gap:24px}
#split{position:relative;cursor:ew-resize;touch-action:pan-y;--cut:50%;width:100%;max-width:calc(58vh * var(--ratio));margin:auto}
#split .crop+ .crop{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
#split:after{content:"";position:absolute;inset:0 auto 0 var(--cut);width:1px;background:white;box-shadow:0 0 3px black}
#wipe{width:100%;accent-color:var(--accent);margin:12px 0;cursor:ew-resize}
#compareChoice{font-size:13px;color:var(--paper);cursor:pointer}
#compareEarlier{accent-color:var(--accent);margin:14px 5px 0 0}
#numbers{margin-top:16px}
#numbers .reading{border-top:1px solid var(--line);padding:5px 0}
#values button{padding:7px 10px}
@media(max-width:1110px){
  aside{width:224px}.brand{flex-wrap:wrap;gap:6px}.brand small{display:none}
  main{margin-left:224px;padding-inline:22px}
  #proofs{gap:18px 10px}
  #photos button{padding-right:5px}
  #proofs[data-columns="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:800px){
  aside{position:static;width:100%;border-right:0}
  header{padding:14px 16px 8px;display:grid;grid-template-columns:1.2fr 1fr;gap:8px}
  .brand,header .row{grid-column:1/-1;margin:0}
  .brand small{display:block}
  header select{margin:0;font-size:13px}
  input[type=search]{font-size:16px;min-width:0}
  #list{display:flex;flex:none;gap:2px;padding:6px 12px;white-space:nowrap}
  #list button{width:auto;flex-shrink:0}
  #list h3,aside footer{display:none}
  main{margin:0;padding:12px 16px 35px}
  .top{padding-bottom:12px}
  .top,#photos{gap:4px}
  #photos button{gap:5px;font-size:12px}
  #sheet{padding-top:14px}
  .tools{margin:13px 0}
  .segments button{padding:7px 10px}
  #size{font-size:10px}
  .compare{display:block}
  #values{margin-top:12px}
  #split{max-width:calc(43vh * var(--ratio))}
  dialog{padding:14px}
}
@media(max-width:580px){
  .top nav{width:100%;justify-content:flex-end;margin-top:6px}
  .top nav button{width:34px;height:34px}
  #position{margin-right:auto}
  #photos{width:100%;justify-content:space-between}
  #photos .crop{height:21px}
  #proofs{grid-template-columns:repeat(2,minmax(0,1fr))}
  #proofs[data-columns="3"]{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
  #proofs[data-columns="3"] .reading{display:block;margin-top:5px;line-height:1.4}
  #proofs[data-columns="3"] strong{display:block;font-size:12px}
  #proofs[data-columns="3"] h3{font-size:11px;min-height:2.9em}
  .reading,.reading strong{font-size:11px}
  article h3{font-size:13px}
  #size{display:block;width:100%}
  .segments button{padding:7px 8px}
}
</style>
</head>
<body>
<aside>
  <header>
    <div class="brand">
      <svg width="27" height="27" viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <circle cx="15" cy="15" r="13"/><circle cx="15" cy="15" r="8"/><circle cx="15" cy="15" r="3" fill="currentColor"/>
      </svg>Silvergrain <small>Photo proofs</small>
    </div>
    <input type="search" aria-label="Find a trial" placeholder="Find a trial…" id="search" autocomplete="off">
    <select id="group" aria-label="Filter by category"><option value="">All categories</option></select>
    <div class="row"><span id="count"></span><button id="reset">Clear filters</button></div>
  </header>
  <div id="list" role="group" aria-label="Photo trials"></div>
  <footer>← → &nbsp; Previous / next trial<br>/ &nbsp; Search &nbsp; · &nbsp; 1–${album.length} &nbsp; Photo</footer>
</aside>
<main>
  <div class="row top">
    <div id="photos" role="group" aria-label="Sample photo"></div>
    <nav aria-label="Browse trials">
      <span id="position"></span>
      <button id="prev" aria-label="Previous trial">←</button><button id="next" aria-label="Next trial">→</button>
    </nav>
  </div>
  <div id="blank" hidden>No matching trials.<br><button id="clear">Show all trials</button></div>
  <section id="sheet">
    <div class="row">
      <div aria-live="polite"><p id="category"></p><h1 id="name"></h1></div>
      <span id="size"></span>
    </div>
    <div class="row tools">
      <div class="segments" id="engines" role="group" aria-label="Renderer"></div>
      <div class="segments" id="versions" role="group" aria-label="Engine version">
        <button id="earlier">Earlier</button><button id="current">Current</button>
      </div>
      <span id="single" hidden>No matching earlier trial</span>
    </div>
    <p id="missing" hidden>WebGPU capture unavailable for one or more values in this trial.</p>
    <div id="proofs"></div>
    <div class="notes">
      <div id="versionNote"></div>
      <p>Open a photo and drag to compare it with the reference. Where available, switch the comparison to the earlier engine at the same setting. The numbers use the original reference for this trial. These are compressed WebP previews. Measurements use the original 8-bit renders, before compression.</p>
      <details>
        <summary>How to read these numbers</summary>
        <p>The first image is the reference. Some trials keep a parent effect enabled, so the reference can already contain an edit. Film and recipe strength use percentages. Other numbers are the tested parameter values.</p>
        <p>Metal vs ref. is the mean absolute change across visible red, green and blue channel values in Metal, from 0 to 255. The web rows compare each browser renderer with Metal at the same setting. Lower means closer agreement. Peak shows the largest individual difference.</p>
        <p>Nearly black and nearly white count visible Metal pixels with brightness below 2 and above 253. Differences above 4 count the share of colour channels that differ from Metal by more than four levels.</p>
        <p>Earlier and Current switch between matching engine runs. Press B to toggle when available. The images are stored locally. You can review them offline without an account or AI.</p>
      </details>
    </div>
  </section>
</main>
<dialog id="viewer" aria-labelledby="detail">
  <div class="row">
    <div><p id="context"></p><h2 id="detail"></h2></div>
    <button id="close" aria-label="Close comparison" autofocus>×</button>
  </div>
  <div class="compare">
    <div>
      <div id="split"></div>
      <input type="range" id="wipe" min="0" max="100" value="50" aria-label="Reveal reference">
      <div class="row"><small id="leftLabel">Reference</small><small id="value"></small></div>
    </div>
    <div>
      <div id="values" class="segments" role="group" aria-label="Adjusted setting"></div>
      <label id="compareChoice" hidden><input type="checkbox" id="compareEarlier">Compare with the earlier engine at this setting</label>
      <div id="numbers"></div>
    </div>
  </div>
</dialog>
<script>(${review.toString()})(${data});</script>
</body></html>`;
writeFileSync(join(output, "index.html"), html, { flag: "wx" });
console.log(join(output, "index.html"), { photos: photos.length, rows: rows.length, files: files.size });
