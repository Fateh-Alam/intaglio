import { useId } from "react";
import type { InterfaceMode } from "./Interface";
import "./mode-mark.css";

/** One set of silhouettes from the menu key up to First Light. */
export function ModeMark({ mode, size = 24 }: { mode: InterfaceMode; size?: number }) {
  const id = "face" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return <svg className="sg-face" data-face-icon={mode} aria-hidden="true" focusable="false"
    width={size} height={size} viewBox="0 0 64 64" fill="none">
    {mode === "classic" ? <>
      <defs>
        <linearGradient id={id} x1="0" x2="0.28" y1="0" y2="1">
          <stop stopColor="#fffdf2" /><stop offset=".78" stopColor="#eee7d8"/><stop offset="1" stopColor="#c8bfad"/>
        </linearGradient>
        <g id={id+"bone"} fill="#f5edda" stroke="#1c1a27" strokeWidth="2.4" strokeLinejoin="round">
          <path d="M15 38Q13 30 7 33Q2 36 6 41Q0 46 5 50Q9 53 13 46L47 57Q48 64 54 62Q59 60 57 56Q64 53 60 48Q57 44 51 50Z"/>
        </g>
      </defs>
      <use href={"#"+id+"bone"} transform="translate(64) scale(-1 1)" />
      <use href={"#"+id+"bone"} />
      <path fill={"url(#"+id+")"} stroke="#1c1a27" strokeWidth="2.6" strokeLinejoin="round"
        d="M32 3C17 3 9 11 9 24Q9 36 20 37L21 42Q21 46 25 46H39Q43 46 43 42L44 37Q55 36 55 24C55 11 47 3 32 3Z"/>
      <g fill="#1b1c27">
        <path d="M17 22Q18 18 24 21L29 24Q29 32 22 32Q15 31 17 22M47 22Q46 18 40 21L35 24Q35 32 42 32Q49 31 47 22"/>
        <path d="M29 36Q32 27 35 36Q35 38 32 37Q29 38 29 36"/>
      </g>
      <path d="M28 42V46M36 42V46" stroke="#1b1c27" strokeWidth="3" strokeLinecap="round" />
    </> : <>
      <defs>
        <radialGradient id={id} cx=".31" cy=".12" r=".91">
          <stop stopColor="#ffac8a"/><stop offset=".48" stopColor="#ff5c68"/><stop offset=".8" stopColor="#fc355c"/><stop offset="1" stopColor="#c7154b"/>
        </radialGradient>
      </defs>
      <path fill="#4ce0dc" d="M8 25Q9 4 33 5Q57 5 57 26L51 33H61V43H54Q50 62 25 61Q5 57 5 37H2V27H8Z"/>
      <path fill={"url(#"+id+")"} d="M5 29C5 11 17 3 33 3Q55 3 56 25H50V35H57Q56 59 31 59C18 59 7 49 7 38H14V29Z"/>
      <g className="sg-slip">
        <path fill="#ff4c63" d="M5 24H18V31H5ZM46 24H62V34H46ZM2 33H18V40H2Z"/>
        <path fill="#ff947e" d="M46 24H62V26H46ZM2 33H14V35H2Z"/>
      </g>
      <path d="M16 37Q29 47 46 34C42 52 23 55 16 37Z" fill="#361529" />
      <path d="M25 46Q33 42 38 46Q32 50 25 46" fill="#ff9b8f" />
      <path d="M17 22Q16 16 21 16Q25 16 25 21V27Q25 31 21 31Q17 31 17 26Z" fill="#301827"/>
      <path d="M40 11C41 18 44 21 51 22C44 24 41 27 40 33C38 26 35 24 29 23C36 21 38 18 40 11Z" fill="#fff8de"/>
      <path d="M12 17Q17 8 29 8" stroke="#ffe6bf" strokeWidth="2.8" strokeLinecap="round" opacity=".62"/>
    </>}
  </svg>;
}
