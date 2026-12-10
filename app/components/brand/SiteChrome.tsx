"use client";

import Link from "next/link";
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { IconArrowUpRight, IconMenu2 } from "@tabler/icons-react";
import { SilvergrainLockup } from "./SilvergrainMark";
import { ColophonFooterMark } from "../ColophonNote";
import edgeprint from "./edgeprint.json";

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

function liftLetter(event: ReactPointerEvent<SVGGElement>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const path = event.currentTarget.querySelector("path");
  if (!path) return;
  path.getAnimations().forEach(animation => animation.cancel());
  path.animate([
    { transform: "none", fill: "currentColor" },
    { transform: "translateY(-3px) rotate(-3deg)", fill: "var(--brand-selenium)", offset: .25 },
    { transform: "none", fill: "currentColor" },
  ], { duration: 525, easing: "ease-out" });
}

export function SiteFooter() {
  return (
    <footer className="edge-footer" id="footer" aria-label="Silvergrain">
      <div className="edge-footer-top">
        <div className="edge-footer-signature">
          <Link href="/" className="edge-footer-name">Silvergrain</Link>
          <h2>A Fateh Alam<br />Product<span>.</span></h2>
          <p>A digital darkroom for developing photographs on your own device.</p>
          <Link className="edge-footer-enter" href="/editor">Open the darkroom <IconArrowUpRight size={16} aria-hidden /></Link>
        </div>
        <nav className="edge-footer-columns" aria-label="Footer">
          <div>
            <h3>Explore</h3>
            <ul>
              <li><Link href="/#library">Film library</Link></li>
              <li><Link href="/#everything">Darkroom tools</Link></li>
              <li><Link href="/#principles">Principles</Link></li>
              <li><Link href="/#mac">Silvergrain for Mac</Link></li>
            </ul>
          </div>
          <div>
            <h3>Darkroom</h3>
            <ul>
              <li><Link href="/editor?sample=1">Edit the sample</Link></li>
              <li><Link href="/presets">Film recipes</Link></li>
              <li><Link href="/changelog">Release journal</Link></li>
            </ul>
          </div>
          <div>
            <h3>Good to know</h3>
            <ul>
              <li>Photos stay on your device</li>
              <li>No account needed</li>
              <li>Works offline after installation</li>
            </ul>
          </div>
        </nav>
      </div>
      <div className="edge-footer-imprint" aria-hidden="true">
        <ColophonFooterMark size={100} />
        <svg viewBox={`0 0 ${edgeprint.width} ${edgeprint.height}`} focusable="false">
          {edgeprint.letters.map(letter => (
            <g key={letter.x} onPointerEnter={liftLetter}>
              <rect x={letter.x} width={letter.width} height={edgeprint.height} fill="transparent" />
              <path d={letter.path} fill="currentColor" fillRule="evenodd" pointerEvents="none" />
            </g>
          ))}
        </svg>
      </div>
      <div className="edge-footer-bottom">
        <p>© {new Date().getFullYear()} Fateh Alam</p>
        <a href="#top">Back to top <span aria-hidden="true">↑</span></a>
      </div>
    </footer>
  );
}
