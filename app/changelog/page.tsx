"use client";

import { IconArchive, IconBrush, IconCamera, IconFileText } from "@tabler/icons-react";
import { FORMAT } from "../lib/brand";
import { SiteHeader, SiteFooter } from "../components/brand/SiteChrome";

const entries = [
  {
    date: "2026-12-08",
    title: "Meet Silvergrain",
    icon: IconCamera,
    body: `Etch is now Silvergrain, named for the silver grains that hold a photograph on film. A new first-run introduction runs on the real render engine, every control was swept through it for correctness, and Contrast, Whites and Vignette respond more predictably at their extremes. Your .${FORMAT.archiveExtension} projects and .${FORMAT.recipeExtension} recipes open exactly as before.`,
  },
  {
    date: "2026-11-24",
    title: "Meet Etch",
    icon: IconCamera,
    body: `Renamed the darkroom to Etch with native .${FORMAT.archiveExtension} projects, .${FORMAT.recipeExtension} look recipes, iconic film look names, and a unified darkroom UI. Existing .intaglio and .int files continue to open seamlessly.`,
  },
  {
    date: "2026-06-25",
    title: "Portable Archive and Recipe Formats",
    icon: IconArchive,
    body: `Introduced portable .${FORMAT.archiveExtension} projects and .${FORMAT.recipeExtension} recipes with embedded, checksum-verified assets.`,
  },
  {
    date: "2026-06-25",
    title: "Deterministic Local Engine",
    icon: IconBrush,
    body: "Every control shares one local WebGL pipeline across preview, 1:1 loupe, proof sheets, and browser export: tone, color mixer, wheels, LUTs, masks, geometry, and creative effects.",
  },
  {
    date: "2026-06-25",
    title: "Collections",
    icon: IconFileText,
    body: "Curated the film room and recipe library with iconic, timeless look profiles ready to apply non-destructively.",
  },
];

export default function Changelog() {
  return (
    <div className="ui-root edge-public flex min-h-screen flex-col">
      <SiteHeader current="/changelog" />

      <main className="relative flex-1">

        <section className="relative mx-auto max-w-[920px] px-4 pb-24 pt-14 sm:px-6 lg:pt-20">
          <div className="max-w-2xl">
            <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-[var(--ui-accent-strong)]">
              Release Journal
            </p>
            <h1 className="type-display mt-4 text-[48px] leading-[1.02] text-white sm:text-[64px]">
              Notes from the darkroom.
            </h1>
            <p className="mt-5 text-[16px] leading-[1.65] text-white/55">
              A concise record of changes that affect how Silvergrain feels, reads, and preserves work. Everything stays local-first.
            </p>
          </div>

          <div className="mt-12 space-y-4">
            {entries.map((entry) => {
              const Icon = entry.icon;
              return (
                <article
                  key={entry.title}
                  className="grid gap-4 rounded-xs bg-white/[0.025] p-6 ring-1 ring-inset ring-white/[0.06] sm:grid-cols-[120px_44px_1fr] sm:items-start sm:gap-5"
                >
                  <time className="ui-num pt-1 text-[12.5px] font-medium text-white/40">
                    {entry.date}
                  </time>
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xs bg-[var(--ui-accent-soft)] text-[var(--ui-accent-strong)]">
                    <Icon size={19} stroke={1.7} />
                  </div>
                  <div>
                    <h2 className="type-display text-[28px] leading-[1.12] text-white">
                      {entry.title}
                    </h2>
                    <p className="mt-2.5 text-[14.5px] leading-[1.65] text-white/60">
                      {entry.body}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
