"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { IconArrowUpRight, IconMenu2 } from "@tabler/icons-react";
import { SilvergrainLockup, SilvergrainWordmark } from "./SilvergrainMark";
import { ColophonFooterMark } from "../ColophonNote";

const mainLinks = [
  { href: "/#library", name: "Library" },
  { href: "/#everything", name: "Tools" },
  { href: "/#principles", name: "Principles" },
  { href: "/presets", name: "Recipes" },
  { href: "/changelog", name: "Journal" },
];

export function SiteHeader({ current = "/" }: { current?: string }) {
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
    <Link key={href} href={href} aria-current={current === href ? "page" : undefined}
      onClick={() => { if (menu.current) menu.current.open = false; }}>{name}</Link>
  ));
  return (
    <header className="edge-header">
      <Link href="/" className="edge-home" aria-label="Silvergrain home"><SilvergrainLockup /></Link>
      <nav className="edge-links" aria-label="Main">{links}</nav>
      <div className="edge-actions">
        <Link href="/editor" className="edge-enter">Open the darkroom <IconArrowUpRight size={16} aria-hidden /></Link>
        <details ref={menu} className="edge-menu">
          <summary aria-label="Site navigation"><IconMenu2 size={20} aria-hidden /></summary>
          <nav aria-label="Mobile navigation">{links}</nav>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="edge-footer">
      <div className="brand-lockup"><ColophonFooterMark size={30} /><SilvergrainWordmark /></div>
      <nav aria-label="Footer">
        <Link href="/">Home</Link><Link href="/editor">Darkroom</Link>
        <Link href="/presets">Recipes</Link><Link href="/changelog">Journal</Link>
      </nav>
    </footer>
  );
}
