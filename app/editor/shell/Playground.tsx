"use client";

import { useRef, useState } from "react";
import { IconArrowBackUp } from "@tabler/icons-react";
import styles from "./Playground.module.css";

interface Props<Look> {
  looks: readonly Look[];
  current?: Look;
  blocked: string | null;
  replacesStack: boolean;
  onRoll: (look: Look) => void;
  onApply: () => void;
  onCancel: () => void;
}

const faces = [[5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]];

// The three visible sides belong to one die. Opposite faces add to seven.
const sides = [[2, 3], [6, 3], [2, 6], [2, 1], [1, 3], [5, 3]];
function Pips({ number }: { number: number }) {
  return (
    <span className={styles.face}>
      {faces[number - 1].map(n => <span key={n} style={{ gridColumn: (n - 1) % 3 + 1, gridRow: Math.ceil(n / 3) }} />)}
    </span>
  );
}

/** Deal real Studio stacks without repeating a look until the pool runs out. */
export function Playground<Look extends { id: string; name: string; group: string }>({
  looks, current, blocked, replacesStack, onRoll, onApply, onCancel,
}: Props<Look>) {
  const main = useRef<Look[]>([]);
  const darkroom = useRef<Look[]>([]);
  const [history, setHistory] = useState<Look[]>([]);
  const button = useRef<HTMLButtonElement>(null);
  const roll = (negative: boolean) => {
    if (blocked) return;
    const pool = negative ? darkroom : main;
    if (!pool.current.length) {
      pool.current = looks.filter(look => (look.group === "Darkroom") === negative && look !== current);
    }
    const [next] = pool.current.splice(Math.floor(Math.random() * pool.current.length), 1);
    if (!next) return;
    setHistory(current ? [...history.slice(-19), current] : []);
    onRoll(next);
  };
  const goBack = () => {
    const last = history.at(-1);
    if (!current || blocked || !last) return;
    setHistory(history.slice(0, -1));
    button.current?.focus({ preventScroll: true });
    onRoll(last);
  };
  const face = current ? looks.indexOf(current) % 6 : 4;
  const finish = (action: () => void) => {
    button.current?.focus({ preventScroll: true });
    action();
  };

  return (
    <div role="group" aria-label="Playground" className={styles.playground}
      onKeyDown={event => {
        if (current && event.key === "ArrowLeft" && history.length && !blocked) {
          event.preventDefault();
          event.stopPropagation();
          goBack();
        } else if (current && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(onCancel);
        }
      }}>
      <button ref={button} type="button" disabled={!!blocked} className={`ui-focus ${styles.roll}`} onClick={event => roll(event.shiftKey)}
        data-negative={current?.group === "Darkroom" || undefined}
        onKeyDown={event => {
          if (event.shiftKey && event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) roll(true);
          }
        }}
        aria-label={current ? "Try another Playground look" : "Playground · Roll a look"}
        title={blocked ?? "Roll a Studio look. Hold Shift for a Darkroom print."}>
        <span key={current?.id} aria-hidden="true" className={styles.die} data-rolled={current ? "" : undefined}>
          <span className={styles.cube}>
            <Pips number={face + 1} />
            <Pips number={sides[face][0]} />
            <Pips number={sides[face][1]} />
          </span>
        </span>
        <span className={styles.name}>{current?.name ?? "Playground"}</span>
        <span className={styles.prompt}>{current ? "Try another" : "Roll a look"}</span>
      </button>
      <span role="status" className={blocked ? styles.notice : "sr-only"}>
        {blocked ?? (current && `Previewing ${current.name}. ${replacesStack ? "Apply replaces your current effects." : "Apply adds this look."}`)}
      </span>
      {current && <div className={styles.actions}>
        {history.length > 0 && <button className="ui-focus" type="button" disabled={!!blocked}
          aria-label="Previous Playground look" title="Previous look (←)" onClick={goBack}>
          <IconArrowBackUp size={17} />
        </button>}
        <button className="ui-focus" type="button" onClick={() => finish(onCancel)}>Cancel</button>
        <button className="ui-focus" type="button" disabled={!!blocked} onClick={() => finish(onApply)}>
          {replacesStack ? "Replace effects" : "Apply look"}
        </button>
      </div>}
    </div>
  );
}
