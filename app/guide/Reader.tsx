"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { IconArrowLeft, IconArrowRight, IconBook2, IconBookmark, IconCheck, IconSearch, IconX } from "@tabler/icons-react";
import { saveFile, showError } from "../lib/platform";
import { useAppLinks } from "../lib/useAppLinks";
import { handbook } from "./handbook";
import { lessons, type Lesson } from "./lessons";
import { byId, findEntries, reference, sections } from "./reference";
import { paths, pageKey, questions, relatedPages } from "./learning";
import { useProgress } from "./progress";
import { SurpriseButton } from "./SurpriseButton";
import "./guide.css";
import "./workbench.css";

// These exercises all have interactive controls and a clearly visible change on Firebird.
const exercises = ["postcard", "presence", "wheels", "glow", "curves", "mixer", "dither", "texture",
  "effect-ripple", "effect-edge-glow", "effect-pixelate", "effect-noir", "effects", "night", "studio-looks"];
export function surpriseLesson(current: string) {
  const pool = exercises.filter(id => id !== current && byId.has(id));
  return byId.get(pool[Math.floor(Math.random() * pool.length)])!;
}

const Sample = dynamic(() => import("./Sample"), { ssr: false });

interface ReaderProps {
  initialId?: string;
  fresh?: boolean;
  close?: () => void;
  practice?: (id: string) => void;
}

async function downloadGuide() {
  try {
    await saveFile(new Blob([handbook()], { type: "text/html;charset=utf-8" }), "Silvergrain-Guide.html");
  } catch {
    await showError("The handbook couldn’t be saved. Check your available space and try again.");
  }
}

function Practice({ lesson, practice, page, fresh }: { fresh?: boolean; lesson: Lesson; page: string; practice?: ReaderProps["practice"] }) {
  const { sample } = useAppLinks();
  if (lesson.mac && process.env.NEXT_PUBLIC_ETCH_TARGET !== "desktop") {
    return <p className="sg-note">{lesson.id === "mac" ? "Use the File menu in Silvergrain for Mac." : "First Light plays in the Mac app only."} You can read all the steps here.</p>;
  }
  return practice ? <button className="sg-do" onClick={() => practice(page)}>{fresh ? "Practice on Firebird" : "Follow on this photo"} <IconArrowRight size={17} /></button>
    : <a className="sg-do" href={sample + encodeURIComponent(page)}>Try with sample <IconArrowRight size={17} /></a>;
}

export function Reader({ initialId, close, practice, fresh }: ReaderProps) {
  const [key, setKey] = useState(initialId ?? lessons[0].id);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [menu, setMenu] = useState(false);
  const embedded = Boolean(close);
  const tray = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const progress = useProgress();
  const { id, path } = pageKey(key);
  const lesson = byId.get(id)!;
  const library = reference.includes(lesson);
  const book = path ? path.ids.map(k => byId.get(k)!) : library ? reference.filter(it => it.section === lesson.section) : lessons;
  const number = book.indexOf(lesson);
  const next = book[number + 1];
  const category = group || (query.trim() ? "" : path?.id ?? (library ? lesson.section : "Lessons"));
  const custom = category === "Saved" || category === "Completed";
  const selection = paths.find(p => p.id === category);
  const results = selection ? selection.ids.map(k => byId.get(k)!)
    : custom ? findEntries(query, "").filter(it => (category === "Saved" ? progress.saved : progress.done).includes(it.id))
    : findEntries(query, category);
  const showSections = !query.trim() && category === "Lessons";
  const resume = progress.last && progress.last !== key && id === "first-edit" && !path ? byId.get(pageKey(progress.last).id) : undefined;
  const complete = progress.done.includes(id);
  const saved = progress.saved.includes(id);
  const question = questions[id];
  const related = relatedPages(lesson).filter(item => item !== next && item !== book[number - 1]);

  useEffect(() => {
    if (close) return;
    const readHash = () => {
      const key = window.location.hash.slice(1);
      setKey(key || lessons[0].id);
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, [close]);

  useEffect(() => {
    if (!menu && window.matchMedia(embedded ? "(max-width: 1160px)" : "(max-width: 930px)").matches) return;
    article.current?.parentElement?.querySelector("nav [aria-current]")?.scrollIntoView({ block: "center" });
  }, [lesson, menu, category, embedded]);

  useEffect(() => {
    article.current?.scrollTo(0, 0);
    tray.current?.scrollTo(0, 0);
    if (!embedded) document.title = lesson.title + " · Silvergrain Guide";
  }, [lesson.title, lesson.id, embedded]);

  function choose(item: Lesson, pathId?: string) {
    const newKey = pathId ? pathId + "/" + item.id : item.id;
    if (!close && window.location.hash !== "#" + newKey) window.location.assign("#" + newKey);
    setKey(newKey);
    progress.remember(newKey);
    setMenu(false);
    if (pathId || (!query.trim() && !custom)) setGroup("");
    article.current?.scrollTo(0, 0);
    requestAnimationFrame(() => article.current?.focus({ preventScroll: true }));
  }

  function browse(value: string) {
    const route = paths.find(p => p.id === value);
    if (route) {
      const target = route.ids.find(k => !progress.done.includes(k)) ?? route.ids[0];
      setQuery("");
      setGroup("");
      choose(byId.get(target)!, value);
    } else setGroup(value);
  }

  function toggleMenu() {
    setMenu(!menu);
    requestAnimationFrame(() => (menu ? menuButton : search).current?.focus());
  }

  return <div className="sg-guide" data-browsing={menu} data-overlay={Boolean(close)}>
    <div className="sg-guide-bar">
      <button type="button" ref={menuButton} aria-expanded={menu} onClick={toggleMenu}>
        {menu ? <IconArrowLeft size={16} /> : <IconBook2 size={16} />} {menu ? "Back to lesson" : "Browse & search"}
      </button>
      <span className="sg-guide-name"><IconBook2 size={17} />Silvergrain guide</span>
      <SurpriseButton roll={() => {
        setQuery(""); setGroup(""); choose(surpriseLesson(id));
      }} />
      {close && <button type="button" className="sg-close-reader" aria-label="Close guide" onClick={close}><IconX size={19} /></button>}
    </div>
    <aside>
      <div className="sg-search">
        <div><IconSearch size={17} aria-hidden />
          <input ref={search} aria-label="Search guide" placeholder="Search tools or questions" value={query}
            onChange={event => { setQuery(event.target.value); setGroup(""); }}
            onKeyDown={event => {
              if (event.key === "Enter" && results.length) choose(results[0], selection?.id);
              if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); }
            }} />
          {query && <button aria-label="Clear search" onClick={() => { setQuery(""); search.current?.focus(); }}><IconX size={17} /></button>}
        </div>
        <select value={category} aria-label="Browse guide" onChange={event => browse(event.target.value)}>
          {query.trim() && <option value="">All results</option>}
          {sections.map(name => <option value={name} key={name}>{name} ({name === "Lessons" ? lessons.length : reference.filter(entry => entry.section === name).length})</option>)}
          <option value="Saved">Saved ({progress.saved.length})</option>
          <option value="Completed">Completed ({progress.done.length})</option>
          <optgroup label="Learning paths">
            {paths.map(p => <option key={p.id} value={p.id}>{p.name} ({p.ids.filter(k => progress.done.includes(k)).length}/{p.ids.length})</option>)}
          </optgroup>
        </select>
        {resume && <button className="sg-resume" onClick={() => {
          setGroup(""); setQuery(""); choose(resume, pageKey(progress.last).path?.id);
        }}>Continue · {resume.title}</button>}
      </div>
      <nav aria-label="Guide contents" key={category + query}>
        {selection && <p className="sg-code">{selection.name}</p>}
        {!showSections && <p className="sg-code" role="status">{results.length} {results.length === 1 ? "entry" : "entries"}</p>}
        {!results.length && <p className="sg-note">{custom && !query ? category === "Saved" ? "Use Save page on a lesson to keep it here." : "Choose Mark complete after trying a lesson." : "Try a shorter search, like “sky” or “grain”."} <button onClick={() => { setGroup("Lessons"); setQuery(""); }}>Browse lessons</button></p>}
        {results.map((item, i) => <div key={item.id}>
          {showSections && item.section !== results[i - 1]?.section && <h2 className="sg-code">{item.section}</h2>}
          <button aria-current={lesson.id === item.id ? "page" : undefined} onClick={() => choose(item, selection?.id)}>
            {progress.done.includes(item.id) && <IconCheck size={15} aria-label="Completed" />} {item.title}
            {query.trim() && <small>{item.section}</small>}
          </button>
        </div>)}
      </nav>
      <button className="sg-download" onClick={() => void downloadGuide()}>Download offline handbook ↓</button>
    </aside>
    <article ref={article} tabIndex={-1} aria-labelledby="sg-lesson">
      <div className="sg-reading">
        <header>
          <p className="sg-code">{path?.name ?? lesson.section}　/　{String(number + 1).padStart(2, "0")} of {book.length}</p>
          <h1 id="sg-lesson">{lesson.title}</h1>
          <p className="sg-intro">{lesson.intro}</p>
          <div className="sg-reading-tools">
            <div className="sg-lesson-actions">
              <button aria-pressed={saved} onClick={() => progress.toggle("saved", id)}>
                <IconBookmark size={15} fill={saved ? "currentColor" : "none"} /> {saved ? "Saved" : "Save page"}
              </button>
              <button aria-pressed={complete} onClick={() => progress.toggle("done", id)}>
                <IconCheck size={16} /> {complete ? "Completed" : "Mark complete"}
                {complete && <span className="sg-noice-seal" aria-hidden>Noice!</span>}
              </button>
            </div>
            {(id === "first-edit" || path) && <label className="sg-paths"><span>Learning path</span>
              <select aria-label="Learning path" value={path?.id ?? ""} onChange={e => e.target.value ? browse(e.target.value) : choose(lesson)}>
                <option value="">Read at your own pace</option>
                {paths.map(p => <option value={p.id} key={p.id}>{p.name} · {p.ids.filter(k => progress.done.includes(k)).length}/{p.ids.length}</option>)}
              </select>
            </label>}
          </div>
          {(saved || complete) && !progress.temporaryOnly && <p className="sg-note">Your saved pages and progress stay on this device.</p>}
          {progress.temporaryOnly && <p role="status" className="sg-note">Storage unavailable. Progress will last for this visit.</p>}

        </header>
        <div ref={tray} className="sg-companion">
          <Practice page={path ? key : id} lesson={lesson} practice={practice} fresh={fresh} />
          <Sample id={lesson.id} />
        </div>
        <div className="sg-copy">
          <p className="sg-path">{lesson.where}</p>
          <ol>
            {lesson.steps.map((step, i) => <li key={i}>
              {library && step.includes(lesson.intro) ? step.replace(lesson.intro, "") : step}
            </li>)}
          </ol>
          <p className="sg-check">{lesson.check}</p>
          {lesson.terms && <dl>{lesson.terms.map(([term, body], i) => <div key={i}><dt>{term}</dt><dd>{body}</dd></div>)}</dl>}
          {question && <details className="sg-question" key={id}>
            <summary><span className="sg-code">Check your understanding</span>{question[0]}<small>Show explanation</small></summary>
            <p>{question[1]}</p>
          </details>}
          {related.length > 0 && <div className="sg-related">
            <h2 className="sg-code">{lesson.section === "Studio looks" ? "Explore the layers" : "Related pages"}</h2>
            {related.map(item => <button key={item.id} onClick={() => { setQuery(""); setGroup(""); choose(item); }}>{item.title} ↗</button>)}
          </div>}
          {path && !next && <p className="sg-note">{path.ids.every(k => progress.done.includes(k)) ? "Path complete. Choose another learning path above." : "End of this path. Mark the lessons you’ve tried as complete. Choose the path again to visit unfinished lessons."}</p>}
          <div className="sg-adjacent">
            {number > 0 && <button onClick={() => choose(book[number - 1], path?.id)}><IconArrowLeft size={16}/> Previous</button>}
            <button onClick={() => choose(next ?? lessons[0], next ? path?.id : undefined)}>{next?.title ?? "Your first edit"} <IconArrowRight size={16}/></button>
          </div>
        </div>
      </div>
    </article>
  </div>;
}
