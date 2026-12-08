import type { Metadata } from "next";
import EngineAudit from "./EngineAudit";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Sweeps every control through the real render graph and reports how each one responds. */
export default function EngineAuditPage(): React.ReactElement {
  return <EngineAudit />;
}
