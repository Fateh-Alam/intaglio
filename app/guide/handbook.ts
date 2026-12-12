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

function article(lesson: Lesson) {
  const { id, title, where, intro, steps, check, terms } = lesson;
  const question = questions[id];
  const related = relatedPages(lesson);
  return `<article id="${escape(id)}">
    <p class="path">${escape(where)}</p>
    <h3>${escape(title)}</h3>
    <p>${escape(intro)}</p>
    <ol>${steps.map(line => "<li>" + escape(line.replace(intro, "").trim()) + "</li>").join("")}</ol>
    <p class="check">${escape(check)}</p>
    ${terms ? "<dl>" + terms.map(([term, copy]) => "<dt>" + escape(term) + "</dt><dd>" + escape(copy) + "</dd>").join("") + "</dl>" : ""}
    ${question ? '<aside><b>' + escape(question[0]) + '</b><p>' + escape(question[1]) + '</p></aside>' : ""}
    ${related.length ? '<p>Read next · ' + related.map(jump).join(" · ") + '</p>' : ""}
    <a href="#contents">Back to contents ↑</a>
  </article>`;
}

// Keep the download usable without JavaScript, a network connection or an editor installation.
export function handbook() {
  const parts = [...groupBy(lessons, l => l.section), ...groupBy(reference, l => l.section)];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Silvergrain · A photographer’s guide</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f5ee;color:#292622;font:17px/1.65 system-ui,sans-serif}
main,nav,header>div{max-width:49rem;margin:auto;padding:2rem 1.4rem}
header{background:#181817;color:#fcf6ec}header>div{padding-block:3.8rem}
h1,h2,h3{font-family:Georgia,serif;line-height:1.08;font-weight:400;margin:.6em 0;text-wrap:balance}
h1{font-size:clamp(42px,7vw,70px)}h2{font-size:2.5rem}h3{font-size:1.9rem}
header small,.path{font:600 .81rem/1.6 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.09em}
header small{color:#e8b895}.path,a{color:#884222}a{text-decoration-thickness:1px;text-underline-offset:3px}
aside{padding:1em;background:#f0e9dc;break-inside:avoid}aside p{margin-bottom:0}
nav>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(17rem,100%),1fr));gap:16px}
nav section{display:grid;align-content:start;gap:.35em;font-size:1rem}nav h3{font:650 1.1rem system-ui}
main section{padding:1rem 0}article{padding:1.4rem 0 2.5rem;border-top:1px solid #baafa3;overflow-wrap:anywhere}
li{padding-left:.5em;margin:.75em 0}li::marker,dt{font-weight:650}dt{margin-top:1em}dd{margin:0}
.check{border-left:3px solid #a9562d;padding:.6em 1em;background:#eee7dc}
article>a{font-size:.88rem}details{margin:1.25em 0}summary{cursor:pointer;font-weight:650}
details div{columns:2 15rem}details a{display:block;padding:4px 0;font-size:.95rem}
@media print{body{font-size:10pt;background:white}header,header small{background:white;color:black}
header>div,main,nav{padding:0}main section{break-before:page}article>a,nav details{display:none}
a{color:inherit}h2,h3,.path,dt{break-after:avoid}li,.check{break-inside:avoid}h2{font-size:19pt}h3{font-size:16pt}}
</style></head>
<body><header><div><small>Silvergrain　 /　 Web &amp; Mac</small>
<h1>A photographer’s guide</h1>
<p>Start with the sample car photograph, follow one exercise with your own picture or look up a tool by name. Use Find in your browser to search these pages offline.</p>
</div></header>
<nav id="contents"><h2>Contents</h2><p>${lessons.length} lessons · ${reference.length} reference entries</p>
<details><summary>Follow a learning path</summary>
${paths.map(path => '<h3>' + escape(path.name) + '</h3>' + path.ids.map(id => jump(byId.get(id)!)).join(" → ")).join("")}
</details><div>
${parts.filter(([, items]) => lessons.includes(items[0])).map(([name, items]) =>
  "<section><h3>" + escape(name) + "</h3>" + items.map(jump).join("") + "</section>").join("")}
</div><h3>Reference</h3>
${parts.filter(([, items]) => reference.includes(items[0])).map(([name, items]) =>
  '<details><summary>' + escape(name) + " (" + items.length + ")</summary><div>" + items.map(jump).join("") + "</div></details>").join("")}
</nav><main>
${parts.map(([name, items]) => "<section><h2>" + escape(name) + "</h2>" + items.map(article).join("") + "</section>").join("")}
</main></body></html>`;
}
