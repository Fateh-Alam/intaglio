# Maintaining Silvergrain’s Journal

Edit [journal.json](journal.json) in the same change as the work. The [website Journal](../app/changelog/page.tsx) reads its dated entries and [CHANGELOG.md](../CHANGELOG.md) is generated from the same file. No scheduled job, API key or publication step is involved.

## Write the note

- **Still in a separate worktree?** Record a short item in `drafts` with an ID, title and summary if you need to track it before integration. Drafts appear in the repository changelog only. The repository is public, so keep private details out of both lists.
- **Making the change here?** Add a dated object to `entries` or extend an existing entry for the same change. When a draft lands, remove it from `drafts` and reuse its ID. Keep published IDs permanent. A single feature can have multiple commits, and one commit can cover multiple features.
- **Publishing a build?** Add an explicit Release or Prerelease entry only once GitHub has published the matching tag. Verify the actual release date and the assets. A version bump, package build or deployment of the coming-soon site doesn't qualify. Keep the old entry when a later build removes a feature.

Use the date in Asia/Karachi, newest first. Explain what the photographer sees, the relevant tool and any limits. For a fix, say what went wrong and how to recognize the correction. Preserve the product name and file extensions that were used at the time.

| Field | Format |
| --- | --- |
| `id` | Stable lower-case words joined by hyphens. Links use `/changelog#id`. |
| `date` | YYYY-MM-DD. Development day for ordinary work, publication day for releases. |
| `kind` | Added, Changed, Fixed, Removed, Edition, Prerelease or Release. |
| `area` | Studio, Editing, Effects, Files, Mac or Web. |
| `title`, `summary`, `details` | Short title, one concrete summary, and an array of one or more details. |
| `commits` | Array of 12-character public commit IDs. Use `[]` for work being committed with its note. Never guess a future hash or link private work. |
| `version` | Only for published builds. Omit the leading v. |

## Check the result

```sh
pnpm changelog
pnpm changelog:check
pnpm test
```

Include the JSON and generated Markdown in the same change. `pnpm changelog:check` compares your local changes with HEAD, including staged and untracked files. The normal test and qualification paths check the generated file. On pull requests and pushes to main, the Journal workflow compares the change with its base. Product, renderer, desktop, test and build changes need a new or revised note. A relevant follow-up can extend one existing entry. Documentation-only changes do not require a separate announcement. To reproduce the comparison locally after committing, run `node scripts/changelog.mjs --check --since "$(git merge-base origin/main HEAD)"`.

## Historical scope

The original review covered the 73 commits through `09300be`, the first Mac candidate at `1b45d1d` and the separate RAW-free edition at `6b2e100`. The second Mac candidate was already on main. The public source excludes local backup histories, duplicate pre-publication branches and tool checkpoints. The three draft summaries reflect separate development worktrees at the time of review.

With the full history, release tags and edition branch fetched, run `pnpm changelog:audit` to verify every backfilled source against its Git date. This historical audit is independent of the day-to-day change check. The GitHub prerelease times were 2026-11-27 13:36 UTC and 19:53 UTC, respectively November 27 and November 28 in Pakistan. The legacy Journal's 1.0.0, 2.0.0 and 2.5.0 names were editorial labels. They have no corresponding GitHub release in that history.
