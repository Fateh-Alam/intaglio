"use client";

import Image from "next/image";
import icons from "../../../src-tauri/app-icons.json";
import { IconChevronDown, IconVersions } from "@tabler/icons-react";
import { ModeMark } from "../../ui/ModeMark";
import { ReferenceDialog } from "./ReferenceDialog";

type MacNote = { id: string; version: string; date: string; title: string; summary: string; details: string[] };
const releases: MacNote[] = JSON.parse(process.env.NEXT_PUBLIC_MAC_NOTES ?? "[]");
const date = new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default function WhatsNew({ close }: { close: () => void }) {
  return <ReferenceDialog title="What’s new" eyebrow="Silvergrain for Mac" icon={<IconVersions size={15} stroke={1.8} />} close={close}>
    <div className="sg-reference-paper ui-scroll overflow-y-auto px-6 py-5" aria-label="Mac releases" tabIndex={0}>
      {releases.map((release, index) => (
        <details className="sg-mac-note" key={release.id} open={index === 0}>
          <summary className="ui-focus cursor-pointer rounded-md">
            <span className="flex items-center gap-3">
              <span className="sg-mac-note-version ui-num">{release.version}</span>
              <time className="text-[11.5px] text-[var(--ui-text-3)]" dateTime={release.date}>{date.format(new Date(release.date))}</time>
              <span aria-hidden className="sg-mac-note-switch ml-auto grid size-7 place-items-center rounded-full bg-[var(--ui-control)]">
                <IconChevronDown size={15} />
              </span>
            </span>
            {release.version === "1.0.0-rc.12" && <span className="sg-note-faces" aria-hidden>
              <ModeMark mode="tactile" size={44}/><ModeMark mode="classic" size={44}/>
            </span>}
            <span className="mt-3 block text-[16px] font-semibold tracking-tight">{release.title}</span>
            {release.version === "1.0.0-rc.11" && <span className="sg-note-icons" aria-label="Dock icon designs">
              {icons.map(icon => <Image key={icon.id} unoptimized src={"/app-icons/" + icon.id + ".png"} alt={icon.name}
                title={icon.name} width={42} height={42} />)}
            </span>}
            <span className="mt-1 block text-[13px] leading-relaxed text-[var(--ui-text-2)]">{release.summary}</span>
          </summary>
          <ul className="mt-3 list-disc space-y-2 pl-4 text-[12.5px] leading-relaxed text-[var(--ui-text-2)]">
            {release.details.map(text => <li key={text} className="pl-1">{text}</li>)}
          </ul>
        </details>
      ))}
    </div>
  </ReferenceDialog>;
}
