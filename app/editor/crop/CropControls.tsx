"use client";

import { useContext } from "react";
import { FeedbackContext } from "../../ui/Interface";
import { IconCheck, IconCrop, IconLine } from "@tabler/icons-react";
import { Button } from "../../ui/Controls";
import { DevSlider } from "../../ui/DevSlider";
import { cropAngle, formatDegrees } from "../develop/tracks";
import { CROP_RATIOS, useCrop, type CropDraft } from "./useCrop";

/** Direct pointer manipulation, with the standard exact and keyboard control below. */
function AngleArc({ rotation, change }: { rotation: number; change: (value: number) => void }) {
  function adjust(event: React.PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    change(Math.atan2(point.x - 160, 214 - point.y) * 180 / Math.PI);
  }
  return (
    <svg className="sg-angle-arc" aria-hidden viewBox="0 0 320 98"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        adjust(event);
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) adjust(event);
      }}>
      <path d="M25.65 79.65 A190 190 0 0 1 294.35 79.65" stroke="currentColor" fill="none" strokeWidth="24" strokeLinecap="round" />
      <path d="M25.65 79.65 A190 190 0 0 1 294.35 79.65" stroke="var(--ui-line-strong)" fill="none" />
      {[-45, -30, -15, 0, 15, 30, 45].map(value => (
        <path key={value} transform={"rotate(" + value + " 160 214)"} d="M160 15v18" stroke="var(--bone)" opacity={value === 0 ? 1 : .55} />
      ))}
      <g transform={"rotate(" + rotation + " 160 214)"}>
        <path d="M143 26C143 16 149 7 160 7S177 16 177 26C177 38 169 43 160 43S143 38 143 26Z" fill="var(--pop)" />
        <path d="M160 11v26" stroke="var(--ink)" strokeWidth="1.5" />
      </g>
      <text x="160" y="88" textAnchor="middle" fill="currentColor">{formatDegrees(rotation)}</text>
    </svg>
  );
}

export function CropControls() {
  const crop = useCrop();
  const personality = useContext(FeedbackContext);
  if (!crop.draft) return null;
  const aspect = crop.rect.width * crop.aspect / crop.rect.height;
  return (
    <section className="sg-crop flex min-h-0 flex-1 flex-col" aria-label="Crop & Straighten controls">
      <div className="flex h-[53px] shrink-0 items-center gap-2.5 border-b border-[var(--ui-line)] px-4">
        {!personality && <IconCrop size={17} stroke={1.6} className="text-[var(--ui-text-2)]" />}
        <h2 className="text-[13px] font-semibold">Crop &amp; Straighten</h2>
        <Button variant="ghost" className="ml-auto h-8 px-2 text-[11.5px]" onClick={crop.reset}>Reset</Button>
      </div>
      <div className="ui-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4">
        <label className="mb-4 flex items-center justify-between gap-4 text-[12px] text-[var(--ui-text-2)]">
          {personality && <span className="sg-crop-ratio" aria-hidden>
            <span style={{ width: 26 * Math.min(1, aspect), height: 26 * Math.min(1, 1 / aspect) }} />
          </span>}
          Aspect ratio
          <select className="ui-focus h-8 min-w-28 rounded-[7px] bg-[var(--ui-control)] px-2 text-[12px] text-[var(--ui-text)]"
            value={crop.draft.ratio} onChange={(event) => crop.change({ ratio: event.target.value as CropDraft["ratio"] })}>
            {Object.entries(CROP_RATIOS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        {personality && <AngleArc rotation={crop.draft.rotation} change={crop.straighten} />}
        <DevSlider label="Angle" min={-45} max={45} step={0.1} defaultValue={0} value={crop.draft.rotation}
          display={cropAngle} onChange={crop.straighten} />
        <Button className="mt-3 w-full" icon={<IconLine size={15} />} aria-pressed={crop.draft.drawHorizon}
          onClick={() => crop.change({ drawHorizon: !crop.draft?.drawHorizon })}>
          {crop.draft.drawHorizon ? "Stop drawing" : "Draw horizon"}
        </Button>
        <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--ui-text-2)]">
          {crop.draft.drawHorizon ? "Drag along a horizon or a vertical edge to level the photo." : "Drag the frame to position it. Pull an edge or a corner to resize."}
        </p>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--ui-line)] px-4 py-3">
        <Button onClick={crop.close}>Cancel</Button>
        <Button variant="primary" icon={<IconCheck size={15} />} onClick={crop.apply}>Apply crop</Button>
      </div>
    </section>
  );
}
