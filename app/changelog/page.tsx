import type { Metadata } from "next";
import { entries } from "../../docs/journal.json";
import { SiteHeader, SiteFooter } from "../components/brand/SiteChrome";
import { BRAND } from "../lib/brand";
import { Journal } from "./Journal";
import styles from "./journal.module.css";

export const metadata: Metadata = {
  title: "Release Journal · Silvergrain",
  description: "Follow Silvergrain from its first browser editor to the Mac prereleases. Find changes to the tools, rendering, file formats and exports.",
  alternates: { canonical: BRAND.domain + "/changelog" },
};

export default function Changelog() {
  return (
    <div className="ui-root edge-public">
      <SiteHeader current="/changelog" />
      <main className={styles.page}>
        <header className={styles.cover}>
          <div>
            <p className={styles.label}>Release Journal</p>
            <h1 aria-label="Notes from the darkroom.">Notes from the <span>darkroom.</span></h1>
            <p className={styles.intro}>
              Follow Silvergrain from the first browser edit in 2025.
              Dates track development. Published builds link to GitHub.
            </p>
          </div>
          <div className={styles.strip} aria-hidden="true">
            {["01", "02", "03"].map(frame => <span key={frame}>{frame}</span>)}
          </div>
        </header>
        <Journal entries={entries} />
      </main>
      <SiteFooter />
    </div>
  );
}
