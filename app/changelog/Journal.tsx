"use client";

import { useEffect, useState } from "react";
import { IconSearch, IconPlus, IconLink } from "@tabler/icons-react";
import type { entries as source } from "../../docs/journal.json";
import styles from "./journal.module.css";

type Entry = (typeof source)[number];
const repo = "https://github.com/Fateh-Alam/intaglio";
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Note({ entry, expanded }: { entry: Entry; expanded: boolean }) {
  const { id, date, title, summary, details, kind, area, commits, version } = entry;
  return (
    <details id={id} className={styles.note} open={expanded}>
      <summary>
        <span className={styles.meta}>
          <time dateTime={date}>{shortDate.format(new Date(date))}</time>
          <span>{area}</span>
          <span>{kind}{version ? " · " + version : ""}</span>
        </span>
        <span className={styles.headline}>{title}</span>
        <span className={styles.summary}>{summary}</span>
        <IconPlus className={styles.plus} size={19} stroke={1.5} aria-hidden />
      </summary>
      <ul>{details.map(text => <li key={text}>{text}</li>)}</ul>
      <div className={styles.sources}>
        {version && <a href={repo + "/releases/tag/v" + version}>View v{version} on GitHub ↗</a>}
        <a href={"#" + id} aria-label={"Permanent link to " + title}><IconLink size={14} aria-hidden /> Permalink</a>
        {commits.length > 0 && <span>Source</span>}
        {commits.map(sha => <a key={sha} href={repo + "/commit/" + sha}>{sha.slice(0, 7)}</a>)}
      </div>
    </details>
  );
}

export function Journal({ entries }: { entries: Entry[] }) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [kind, setKind] = useState("");
  const [target, setTarget] = useState("");
  const terms = query.toLowerCase().match(/\S+/g) ?? [];
  const groups = new Map<string, Entry[]>();
  let count = 0;

  for (const entry of entries) {
    if (area && entry.area !== area) continue;
    if (kind && entry.kind !== kind) continue;
    const date = new Date(entry.date);
    const searchable = [entry.title, entry.summary, ...entry.details, entry.date, monthName.format(date),
      entry.kind, entry.area, entry.version && "v" + entry.version, ...entry.commits].join(" ").toLowerCase();
    if (!terms.every(term => searchable.includes(term))) continue;
    const month = entry.date.slice(0, 7);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month)!.push(entry);
    count++;
  }

  function clear() {
    setQuery("");
    setArea("");
    setKind("");
  }

  useEffect(() => {
    // Restore a shared entry even when a browser's Back action lands inside a filtered list.
    const follow = () => {
      const id = window.location.hash.slice(1);
      if (!entries.some(entry => entry.id === id)) return;
      clear();
      setTarget(id);
      requestAnimationFrame(() => {
        const note = document.getElementById(id);
        if (note instanceof HTMLDetailsElement) {
          note.open = true;
          note.scrollIntoView({ block: "start" });
        }
      });
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [entries]);

  const months = [...groups].map(([key, notes]) => ({ key, notes, label: monthName.format(new Date(notes[0].date)) }));
  return (
    <div className={styles.layout}>
      <aside className={styles.index} aria-label="Journal index">
        <div className={styles.controls}>
          <label className={styles.search}>
            <IconSearch size={17} stroke={1.6} aria-hidden />
            <input type="search" aria-label="Search the Journal" placeholder="Search the Journal"
              value={query} onChange={event => setQuery(event.target.value)} maxLength={100} />
          </label>
          <select aria-label="Area" value={area} onChange={event => setArea(event.target.value)}>
            <option value="">All areas</option>
            {[...new Set(entries.map(entry => entry.area))].sort().map(name => <option key={name}>{name}</option>)}
          </select>
          <select aria-label="Change type" value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">All changes</option>
            {[...new Set(entries.map(entry => entry.kind))].sort().map(name => <option key={name}>{name}</option>)}
          </select>
          <div className={styles.results}>
            <span role="status">{count} {count === 1 ? "entry" : "entries"}</span>
            {(query || kind || area) && <button type="button" onClick={clear}>Clear filters</button>}
          </div>
        </div>
        <nav className={styles.months} aria-label="Jump to month">
          {months.map(({ key, label, notes }) => (
            <a key={key} href={"#month-" + key}>{label} <span>{notes.length}</span></a>
          ))}
        </nav>
      </aside>
      <div className={styles.timeline}>
        {!count && <p>No entries match these filters. Try a tool name, file extension or year.</p>}
        {months.map(({ key, label, notes }) => (
          <section key={key} id={"month-" + key} aria-label={label}>
            <h2>{label}</h2>
            {notes.map(entry => <Note key={entry.id} entry={entry} expanded={target === entry.id || terms.length > 0} />)}
          </section>
        ))}
      </div>
    </div>
  );
}
