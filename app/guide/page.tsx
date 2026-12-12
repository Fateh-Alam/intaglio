import type { Metadata } from "next";
import { SiteHeader } from "../components/brand/SiteChrome";
import { Reader } from "./Reader";

export const metadata: Metadata = {
  title: "Silvergrain Guide · Learn to edit photos",
  description: "Learn Silvergrain one photograph at a time. Search step-by-step tutorials, preview films and creative effects, and practice in the editor.",
  alternates: { canonical: "/guide" },
};

export default function GuidePage() {
  return <>
    <SiteHeader current="/guide" />
    <main><Reader /></main>
  </>;
}
