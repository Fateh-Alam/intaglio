import { useContext, useState } from "react";
import { FeedbackContext } from "../ui/Interface";
import "./surprise.css";

const faces = [[1, 3, 5, 7, 9], [1, 5, 9], [1, 3, 4, 6, 7, 9], [3, 7], [1, 3, 7, 9], [5]];

export function SurpriseButton({ roll }: { roll: () => void }) {
  const [turn, setTurn] = useState(0);
  const sound = useContext(FeedbackContext);
  return <button className="sg-roll ui-focus" title="Pick a surprise exercise on Firebird" type="button"
    onClick={() => {
      setTurn(count => count + 1);
      sound?.play("rocker");
      roll();
    }}>
    <span className="sg-die" key={turn} data-rolling={turn > 0 || undefined} aria-hidden>
      {faces[turn % faces.length].map(n => <i key={n} style={{ gridArea: Math.ceil(n / 3) + " / " + ((n - 1) % 3 + 1) }} />)}
    </span>
    Surprise me
  </button>;
}
