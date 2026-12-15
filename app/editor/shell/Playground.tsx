"use client";

import { useRef } from "react";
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

/** Deal real Studio stacks without repeating a look until the pool runs out. */
export function Playground<Look extends { id: string; name: string; group: string }>({
  looks, current, blocked, replacesStack, onRoll, onApply, onCancel,
}: Props<Look>) {
  const pool = useRef<Look[]>([]);
  const button = useRef<HTMLButtonElement>(null);
  const roll = () => {
    if (!pool.current.length) {
      pool.current = looks.filter(look => look.group !== "Darkroom" && look !== current);
    }
    const [next] = pool.current.splice(Math.floor(Math.random() * pool.current.length), 1);
    if (next) onRoll(next);
  };
  const face = current ? looks.indexOf(current) % 6 : 4;
  const finish = (action: () => void) => {
    button.current?.focus({ preventScroll: true });
    action();
  };

  return (
    <div role="group" aria-label="Playground" className={styles.playground}
      onKeyDown={event => {
        if (current && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(onCancel);
        }
      }}>
      <button ref={button} type="button" disabled={!!blocked} className={`ui-focus ${styles.roll}`} onClick={roll}
        aria-label={current ? "Try another Playground look" : "Playground · Roll a look"}
        title={blocked ?? "Preview a random Studio look on this photo"}>
        <span key={current?.id} aria-hidden="true" className={styles.die} data-rolled={current ? "" : undefined}>
          {faces[face].map(n => <span key={n} style={{ gridColumn: (n - 1) % 3 + 1, gridRow: Math.ceil(n / 3) }} />)}
        </span>
        <span className={styles.name}>{current?.name ?? "Playground"}</span>
        <span className={styles.prompt}>{current ? "Try another" : "Roll a look"}</span>
      </button>
      <span role="status" className={blocked ? styles.notice : "sr-only"}>
        {blocked ?? (current && `Previewing ${current.name}. ${replacesStack ? "Apply replaces your current effects." : "Apply adds this look."}`)}
      </span>
      {current && <div className={styles.actions}>
        <button className="ui-focus" type="button" onClick={() => finish(onCancel)}>Cancel</button>
        <button className="ui-focus" type="button" disabled={!!blocked} onClick={() => finish(onApply)}>
          {replacesStack ? "Replace effects" : "Apply look"}
        </button>
      </div>}
    </div>
  );
}
