import shape from "../components/brand/edgeprint.json";
import { lessons, type Lesson } from "./lessons";
import { paths, questions, relatedPages } from "./learning";
import { byId, reference } from "./reference";

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function groupBy(items: Lesson[], key: (lesson: Lesson) => string) {
  const groups = new Map<string, Lesson[]>();
  for (const item of items) {
    const label = key(item);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(item);
  }
  return [...groups];
}

const jump = (item: Lesson) => '<a href="#' + escape(item.id) + '">' + escape(item.title) + '</a>';

const folio = (n: number) => String(n + 1).padStart(2, "0");

// Keep the brand outlines local, including when the file is opened from Finder.
function cover() {
  const ticks = Array.from({ length: 48 }, (_, i) =>
    `<path d="M0 -89v${i % 4 ? 4 : 10}" transform="rotate(${i * 7.5})" />`).join("");
  return `<header>
    <div class="wordmark" role="img" aria-label="Silvergrain">
      <svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="${shape.mark}"/></svg>
      <svg viewBox="0 0 ${shape.width} ${shape.height}">${shape.letters.map(letter => `<path fill-rule="evenodd" d="${letter.path}"/>`).join("")}</svg>
    </div>
    <div class="dial" aria-hidden="true">
      <svg viewBox="-100 -100 200 200">
        <g stroke="currentColor" stroke-width="2" stroke-linecap="round">${ticks}</g>
        <path fill="#ff405c" d="M-7 -94H7L0 -78Z"/>
        <circle r="61" fill="#141621" stroke="#797981" stroke-width="2"/>
        ${Array.from({ length: 6 }, (_, i) => `<path transform="rotate(${i * 60})" d="M-52 -29A59 59 0 0 1 30 -51L-16 -27L-31 0Z" fill="hsl(230 13% ${30 + i * 4}%)"/>`).join("")}
        <circle r="25" fill="#ff405c"/><circle cx="-9" cy="-9" r="6" fill="#ffe1d3"/>
      </svg>
    </div>
    <h1>A photographer’s<br>guide</h1>
    <p>Take the Firebird for a spin, follow a lesson with your own photograph or look up a tool by name.</p>
    <div class="imprint">Offline edition <span>${lessons.length} lessons · ${reference.length} reference entries</span></div>
  </header>`;
}

function article(lesson: Lesson, i: number) {
  const { id, title, where, intro, steps, check, terms } = lesson;
  const question = questions[id];
  const related = relatedPages(lesson);
  const lines = steps.map(line => line.replace(intro, "").trim()).filter(Boolean);
  return `<article id="${escape(id)}" tabindex="-1">
    <p class="path"><b>${folio(i)}</b> ${escape(where)}</p>
    <h3>${escape(title)}</h3>
    <p class="intro">${escape(intro)}</p>
    <ol>${lines.map(line => "<li>" + escape(line) + "</li>").join("")}</ol>
    <p class="check"><b>Check the result</b>${escape(check)}</p>
    ${terms?.length ? "<dl>" + terms.map(([term, copy]) => "<dt>" + escape(term) + "</dt><dd>" + escape(copy) + "</dd>").join("") + "</dl>" : ""}
    ${question ? `<aside><strong>${escape(question[0])}</strong>
      <label><input type="checkbox"> Show answer</label><p>${escape(question[1])}</p></aside>` : ""}
    <footer>${related.length ? '<div>Read next · ' + related.map(jump).join(" · ") + '</div>' : ""}
    <a href="#contents">Contents ↑</a></footer>
  </article>`;
}

const styles = `
*{box-sizing:border-box}
:root{--ink:#191b26;--bone:#f1ebdd;--pop:#ff405c;--rim:inset 0 2px 1px #fffc,inset 0 -2px 2px #49362630;--lift:0 2px 2px #241f2730,0 6px 12px -5px #110e1f66;--type:"Iowan Old Style","Palatino Linotype",Georgia,serif}
html{scroll-padding-top:5.3rem}
body{margin:0;background:var(--ink);font:17px/1.62 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.book{--page:var(--bone);--text:var(--ink);--soft:#554f51;--accent:#a71937;--rule:#57493c38;--well:#e7dfcf;color:var(--text);margin:auto;width:min(calc(100% - 2rem),54rem);padding:0 0 4rem;overflow-wrap:anywhere}
:focus-visible{outline:3px solid var(--pop);outline-offset:4px;border-radius:4px}
::selection{background:#ffb7c0;color:var(--ink)}
a{color:var(--accent);text-decoration-thickness:1px;text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
h1,h2,h3{font:500 1.03em/1.04 var(--type);text-wrap:balance;letter-spacing:-.036em;margin:0}
h1{font-size:clamp(1.85rem,7.2vw,3.95rem);margin:.8em 0 .22em}
h2{font-size:2.6em}
h3{font-size:2em}
header,nav,article,.section{padding:clamp(1.35rem,5.5vw,4.25rem);background:var(--page)}
header{position:relative;background:linear-gradient(155deg,#fffbf3,var(--bone) 68%,#d6cebc);color:var(--ink);border-radius:18px 78px 32px 32px;box-shadow:var(--rim),0 8px 0 #a59b8e,0 16px 20px #05071680;margin-bottom:1.6rem}
.wordmark{display:flex;gap:6px;align-items:center}
.wordmark svg{width:2em;fill:currentColor}
.wordmark svg+svg{width:7.5em}
header p{max-width:39ch;font-size:1.07em}
.dial{width:100%;grid-area:2 / 2 / 4 / 3;align-self:center;color:var(--bone);border-radius:50%;background:linear-gradient(150deg,#535460,#161721 74%);box-shadow:inset 0 3px 2px #ffffff55,0 4px 0 #121321,0 14px 16px #21142466}
.dial svg{width:100%;display:block;transform:rotate(26deg)}
@media screen{
 header{display:grid;grid-template-columns:minmax(0,1fr) 27%;column-gap:4%}
 .wordmark,.imprint{grid-column:1/-1}
 .wordmark svg{max-width:80%}
 header p{margin:0}
}
.imprint,.path,.section span,.check b{font:650 .76em/1.5 ui-monospace,"SFMono-Regular",monospace;letter-spacing:.065em;text-transform:uppercase}
.imprint,footer{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.6em;border-top:1px solid #66574044;margin-top:2.3em;padding-top:1.2em}
.imprint:before{content:"";background:var(--pop);border-radius:50%;width:1em;height:1em;align-self:center;box-shadow:var(--rim)}
.imprint span{margin-left:auto}
.keys{position:sticky;top:.45rem;z-index:2;margin:.8rem auto;display:flex;gap:6px;width:fit-content;padding:6px;border-radius:28px;background:#2f3040;box-shadow:inset 0 2px 2px #ffffff21,0 6px 14px #08091955}
.keys>*{display:grid;place-items:center;min-height:37px;border-radius:22px;padding:0 .96em;font-size:.81rem;font-weight:680;background:linear-gradient(#fffaf0,#e3dccf);color:var(--ink);box-shadow:var(--rim),var(--lift);text-decoration:none;cursor:pointer}
.keys>*:active{transform:translateY(2px)}
.keys input{position:absolute;width:1px;height:1px;opacity:0}
.keys label:focus-within{outline:3px solid #fff;outline-offset:3px}
.keys label:has(:checked){background:var(--pop);box-shadow:inset 0 3px 3px #0003}
.keys:has(#reader-large:checked)~.book{font-size:1.22em}
.keys:has(#reader-ink:checked)~.book{--page:#262837;--text:#f8f1e1;--soft:#d7d3cc;--accent:#ff93a4;--rule:#ffffff35;--well:#1b1c29}
nav,article{border-radius:26px;box-shadow:inset 0 1px #fff4,0 4px 8px #07081a44}
nav h3,dt{font-weight:710;font-size:1.05em;line-height:1.35;letter-spacing:-.018em;margin:1.4em 0 .5em}
nav h3{font-family:inherit;font-size:1.12em;line-height:1.32;font-weight:700}
nav>p,.path,footer{color:var(--soft)}
details{border-top:1px solid var(--rule)}
summary{cursor:pointer;font-weight:660;padding:.8em 0}
summary::marker,li::marker,dt,.check b{color:var(--accent);font-weight:700}
summary small{float:right;font:600 .85em/1.8 ui-monospace,monospace}
.index{columns:2 15rem;column-gap:2em}
.index section{break-inside:avoid}
.index a{display:block;line-height:1.38;padding:.4em 0;color:var(--text);text-decoration:none;border-bottom:1px solid var(--rule);break-inside:avoid}
.index a:hover{color:var(--accent);text-decoration:underline}
#reference-index{padding-top:1em;font-size:2em;margin-bottom:.55em}
.section{background:none;color:var(--bone);padding-block:2.8em 1.5em}
.section span{display:inline-block;color:#ff8294;margin-bottom:.65em}
article{margin-bottom:.85rem}
article:target{box-shadow:inset 6px 0 var(--pop)}
article:focus{outline:none}
.path{display:flex;gap:1em;align-items:center;margin:0 0 1.45em}
.path b{color:var(--ink);background:var(--pop);padding:.35em .75em;border-radius:15px;box-shadow:var(--rim),var(--lift)}
.intro{font:1.22em/1.44 var(--type);margin:.85em 0}
ol{padding-left:1.45em}
li{padding-left:.55em;margin:.75em 0}
.check{background:var(--well);padding:1em 1.25em;border-radius:19px;box-shadow:inset 0 2px 5px #15142023,0 1px #ffffff40}
.check b{display:block;margin-bottom:.45em}
dd{margin:0}
aside{border-left:4px solid var(--pop);padding-left:1em;margin-top:1.4em}
aside label{display:block;width:fit-content;cursor:pointer;margin-top:.4em;color:var(--accent);font-weight:650;accent-color:var(--accent)}
aside:has(input:not(:checked)) p{display:none}
footer{border-color:var(--rule);font-size:.87em}
footer>a{white-space:nowrap}
@media(max-width:680px){
 .book{width:calc(100% - 1rem)}
 header{border-radius:16px 36px 22px 22px}
 .dial{grid-area:1 / 2 / 2 / 3}
 header{grid-template-columns:minmax(0,1fr) 20%}
 .wordmark{grid-column:1}
 header h1,header p{grid-column:1/-1}
 h1{font-size:clamp(1.8rem,9vw,3.7rem);margin-top:.52em}
 header p{font-size:1em}
 .imprint{font-size:.65em}
 .keys>*{padding:0 .82em;font-size:.77rem}
 h2{font-size:2em}h3{font-size:1.7em}
}
@media print{
 @page{margin:16mm}
 *{color:black!important;background:none!important;box-shadow:none!important}
 body{font:10.5pt/1.42 Georgia,serif}
 .book,.keys:has(#reader-large:checked)~.book{width:100%;font-size:inherit;padding:0}
 .keys,.dial,.imprint:before,nav details,nav>p,#reference-index,aside label,footer>a{display:none}
 header,nav,article,.section{padding:0;border-radius:0}
 header{margin-bottom:2em}h1{font-size:32pt;margin:.6em 0}
 h2{font-size:22pt;margin-bottom:1em}h3{font-size:16pt}
 main>section{break-before:page}
 .index a{border:none;padding:.12em 0}
 article{padding-top:1.3em;border-top:1px solid #888;margin:1.6em 0}
 .path{margin-bottom:.5em}.path b,.check{padding:0}
 .intro{font-size:11.5pt}
 h2,h3,.section,.path,dt{break-after:avoid}
 aside p{display:block!important}
 li,aside,.check,dt,footer{break-inside:avoid}
 footer{margin:1em 0;padding-top:.5em;border:none}
 a{text-decoration:none}
}
`;

// A self-contained field guide. Native controls and anchors work without scripts.
export function handbook() {
  const chapters = groupBy(lessons, l => l.section);
  const library = groupBy(reference, l => l.section);
  const parts = [...chapters, ...library];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Silvergrain · A photographer’s guide</title>
<style>${styles}</style></head>
<body>
<div class="keys" role="group" aria-label="Reading controls">
  <a href="#contents">Contents</a><a href="#reference-index">Reference</a>
  <label><input type="checkbox" id="reader-large" aria-label="Larger text">A+</label>
  <label><input type="checkbox" id="reader-ink" aria-label="Dark paper">Ink</label>
</div>
<div class="book">
${cover()}
<nav id="contents" aria-label="Contents"><h2>Contents</h2>
<p>Use Find (⌘F or Ctrl+F) to search every page. Print with ⌘P or Ctrl+P.</p>
<details><summary>Follow a learning path</summary>
${paths.map(path => '<h3>' + escape(path.name) + '</h3><p>' + path.ids.map(id => jump(byId.get(id)!)).join(" → ") + "</p>").join("")}
</details><div class="index">
${chapters.map(([name, items]) =>
  "<section><h3>" + escape(name) + "</h3>" + items.map(jump).join("") + "</section>").join("")}
</div>
<h2 id="reference-index">Reference</h2>
${library.map(([name, items]) =>
  '<details><summary><small>' + items.length + "</small>" + escape(name) + '</summary><div class="index">' + items.map(jump).join("") + "</div></details>").join("")}
</nav><main>
${parts.map(([name, items], i) => `<section>
<div class="section"><span>${i < chapters.length ? "Chapter " + folio(i) : "Reference"}</span><h2>${escape(name)}</h2></div>
${items.map(article).join("")}</section>`).join("")}
</main></div></body></html>`;
}
