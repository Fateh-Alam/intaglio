import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const data = "docs/journal.json";
const output = "CHANGELOG.md";
const repository = "https://github.com/Fateh-Alam/intaglio";
const { values } = parseArgs({ options: {
  check: { type: "boolean" }, working: { type: "boolean" },
  since: { type: "string" }, audit: { type: "boolean" },
} });
const read = path => readFileSync(path, "utf8");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const { drafts, entries } = JSON.parse(read(data));
const ids = new Set();
const refs = new Set();

function verify(condition, message) {
  if (!condition) throw new Error(message);
}

const nonempty = value => typeof value === "string" && value.trim().length > 0 && !value.includes("\n");
verify(Array.isArray(drafts) && Array.isArray(entries) && entries.length, "Journal needs drafts and dated entries.");
for (const note of [...drafts, ...entries]) {
  verify(nonempty(note.id) && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(note.id) && note.id !== "top" && !note.id.startsWith("month-") && !ids.has(note.id), "Invalid or repeated journal ID: " + note.id);
  ids.add(note.id);
  verify(nonempty(note.title) && nonempty(note.summary), "Missing title or summary for " + note.id);
}
for (const [index, note] of entries.entries()) {
  const { date, id, area, kind, version, details, commits } = note;
  const stamp = Date.parse(date + "T00:00:00Z");
  verify(Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === date, "Invalid date for " + id);
  verify(!index || entries[index - 1].date >= date, "Order the Journal newest first: " + id);
  verify(["Studio", "Editing", "Effects", "Files", "Mac", "Web"].includes(area), "Unknown area for " + id);
  verify(["Added", "Changed", "Fixed", "Removed", "Edition", "Prerelease", "Release"].includes(kind), "Unknown change kind for " + id);
  const release = kind === "Prerelease" || kind === "Release";
  verify(release ? /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/.test(version) : version === undefined, "Only published builds carry version tags: " + id);
  verify(Array.isArray(details) && details.length && details.every(nonempty), "Explain the change in " + id);
  verify(Array.isArray(commits) && commits.every(id => /^[0-9a-f]{12}$/.test(id)) && new Set(commits).size === commits.length, "Invalid source commits for " + id);
  commits.forEach(id => refs.add(id));
}

const lines = [
  "# Silvergrain changelog", "",
  "The editor began as Nyvarra Studio and passed through Ormond, Intaglio and Etch. The names and file formats below belong to their time.", "",
  "Dates follow development in Asia/Karachi. Only entries with a GitHub release link record published builds. A candidate in the source tree can be ahead of the Mac downloads.", "",
  "[Journal source](docs/journal.json) · [How to add a note](docs/CHANGELOG.md)", "",
  "<!-- Generated from docs/journal.json by pnpm changelog. -->", "",
];
if (drafts.length) {
  lines.push("## Unreleased", "", "Separate work in progress. These drafts are omitted from the website.", "");
  for (const note of drafts) lines.push("- **" + note.title + ".** " + note.summary);
  lines.push("");
}
const month = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", timeZone: "UTC" });
const months = [...new Set(entries.map(note => month.format(new Date(note.date))))];
lines.push(months.map(label => "[" + label + "](#" + label.toLowerCase().replace(" ", "-") + ")").join(" · "), "");
let lastMonth;
for (const { date, title, summary, area, kind, version, details, commits } of entries) {
  const label = month.format(new Date(date));
  if (lastMonth !== label) lines.push("## " + label, "");
  lastMonth = label;
  lines.push("### " + date + " · " + title, "", "**" + area + " · " + kind + "**" +
    (version ? " · [v" + version + "](" + repository + "/releases/tag/v" + version + ")" : ""), "", summary, "");
  for (const item of details) lines.push("- " + item);
  if (commits.length) lines.push("", "Source · " + commits.map(id => "[" + id.slice(0, 7) + "](" + repository + "/commit/" + id + ")").join(" · "));
  lines.push("");
}
const markdown = lines.join("\n");
if (values.check || values.working || values.since || values.audit) {
  verify(read(output) === markdown, "CHANGELOG.md is out of date. Run pnpm changelog and include the result.");
} else {
  writeFileSync(output, markdown);
}

if (values.since || values.working) {
  const base = values.since ?? git("rev-parse", "HEAD");
  verify(/^[a-f0-9]{40}$/.test(base), "Expected a full Git commit for --since.");
  const diff = git("diff", "--name-only", "--no-renames", base, ...(values.working ? [] : ["HEAD"]), "--").split("\n");
  if (values.working) diff.push(...git("ls-files", "--others", "--exclude-standard").split("\n"));
  const tracked = path => /^(?:app|public|prelaunch|src-tauri|crates|scripts|tests|\.github\/workflows)\//.test(path) ||
    /^(?:package\.json|pnpm-(?:lock|workspace)\.yaml|.*\.config\.[cm]?[tj]s|tsconfig\.json|wrangler\.jsonc|\.node-version|\.npmrc)$/.test(path);
  if (git("ls-tree", "--name-only", base, "--", data)) {
    const old = JSON.parse(git("show", base + ":" + data));
    for (const note of old.entries) {
      verify(entries.some(entry => entry.id === note.id), "Keep existing Journal links intact: " + note.id);
    }
    if (diff.some(tracked)) {
      const revised = previous => note => {
        const prior = previous.find(entry => entry.id === note.id);
        return !prior || prior.title !== note.title || prior.summary !== note.summary ||
          JSON.stringify(prior.details) !== JSON.stringify(note.details) || prior.kind !== note.kind;
      };
      verify(entries.some(revised(old.entries)) || drafts.some(revised(old.drafts)),
        "Update docs/journal.json for this change and run pnpm changelog. Related fixes may share a note.");
    }
  }
}

if (values.audit) {
  // Fixed public backfill boundary. Includes the separate rc.1 tag and RAW-free edition.
  const rows = git("log", "--format=%H%x20%cI",
    "09300be7c698a9ced3754684f0442270dca91b1f", "1b45d1d37b9bd1ecee7ef0806a8c1795da746e2f",
    "6b2e100d8770aa1a1444c1bda09fb34611d8e600").split("\n");
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" });
  for (const row of rows) {
    const [sha, stamp] = row.split(" ");
    const date = day.format(new Date(stamp));
    verify(entries.some(note => note.date === date && note.commits.includes(sha.slice(0, 12))), "Missing dated source for " + sha);
  }
  for (const sha of refs) git("rev-parse", "--verify", sha + "^{commit}");
  console.log("Verified all " + rows.length + " historical commits against Git.");
}
console.log(entries.length + " dated entries, " + drafts.length + " drafts, " + refs.size + " distinct sources.");
