import Link from "next/link";
import { SilvergrainLockup } from "./components/brand/SilvergrainMark";

export default function NotFound() {
  return (
    <main className="ui-root grid min-h-dvh place-items-center px-6">
      <div className="edge-start-frame max-w-md bg-[var(--ui-panel)] p-8">
        <SilvergrainLockup />
        <h1 className="type-display mt-8 text-5xl">Page not found</h1>
        <p className="my-5 text-[var(--ui-text-2)]">This address doesn’t lead to a page in Silvergrain.</p>
        <Link className="edge-enter" href="/">Back to Silvergrain</Link>
      </div>
    </main>
  );
}
