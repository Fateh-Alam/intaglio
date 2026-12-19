"use client";

import Link from "next/link";
import { useAppLinks } from "../../lib/useAppLinks";
import { useEffect, useRef } from "react";
import { IconArrowUpRight, IconMenu2 } from "@tabler/icons-react";
import { SilvergrainLockup, SilvergrainWordmark } from "./SilvergrainMark";
import { ColophonFooterMark } from "../ColophonNote";
import { ContactPrint } from "./ContactPrint";
import { openDarkSlide } from "./keepsakeGame";
import { SEAL_URL } from "../../editor/onboarding/keepsake";
import "./darkroom.css";
import "./dark-slide.css";

const mainLinks = [
  { href: "/#library", name: "Library" },
  { href: "/#everything", name: "Tools" },
  { href: "/recipes", name: "Shelf" },
  { href: "/#mac", name: "Mac" },
  { href: "/presets", name: "Recipes" },
  { href: "/guide", name: "Guide" },
  { href: "/changelog", name: "Journal" },
];

export function SiteHeader({ current = "/" }: { current?: string }) {
  const linksForVisit = useAppLinks();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.current?.open) return;
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);
  const links = mainLinks.map(({ href, name }) => (
    <Link key={href} href={href === "/guide" ? linksForVisit.guide : href} aria-current={current === href ? "page" : undefined}
      onClick={() => { if (menu.current) menu.current.open = false; }}>{name}</Link>
  ));
  return (
    <header className="edge-header">
      <Link href="/" className="edge-home" aria-label="Silvergrain home"><SilvergrainLockup /></Link>
      <nav className="edge-links" aria-label="Main">{links}</nav>
      <div className="edge-actions">
        <Link href={linksForVisit.editor} className="edge-enter">Open the darkroom <IconArrowUpRight size={16} aria-hidden /></Link>
        <details ref={menu} className="edge-menu">
          <summary aria-label="Site navigation"><IconMenu2 size={20} aria-hidden /></summary>
          <nav aria-label="Mobile navigation">{links}</nav>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const links = useAppLinks();
  return (
    <footer className="sg-last-frame" id="footer" aria-label="Silvergrain">
      <ContactPrint />
      <div className="sg-tail">
        <div className="sg-tail-identity"><ColophonFooterMark size={32} /><SilvergrainWordmark /></div>
        <nav aria-label="Footer">
          <Link href={links.editor}>Open the darkroom ↗</Link>
          <Link href="/#library">Film library</Link>
          <Link href="/#mac">Mac download</Link>
          <Link href="/#principles">Principles</Link>
          <Link href="/recipes">Community recipes</Link>
          <Link href="/presets">Recipes</Link>
          <Link href={links.guide}>Guide</Link>
          <Link href="/changelog">Journal</Link>
          <a href="#top">Back to top ↑</a>
        </nav>
        <div className="sg-tail-credit">
          <small>© {new Date().getFullYear()} Fateh Alam</small>
          <button type="button" className="sg-private-line" onClick={event => openDarkSlide(event.currentTarget, SEAL_URL)}>If you&#39;re who I think you are, click here.</button>
        </div>
      </div>
    </footer>
  );
}
