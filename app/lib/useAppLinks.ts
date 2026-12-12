"use client";

import { useSyncExternalStore } from "react";
import { LEGACY_WEB_ORIGIN } from "./brand";

// The old editor's saved photographs live on its own browser origin. Keep an
// explicit recovery visit on that origin without carrying other query data.
export function appLinks(location: string) {
  const url = location ? new URL(location) : undefined;
  const origin = url?.origin ?? "";
  const recovery = origin === LEGACY_WEB_ORIGIN && url?.searchParams.get("recover") === "1";
  const editor = recovery ? "/editor?recover=1" : "/editor";
  return {
    origin,
    editor,
    guide: recovery ? "/guide?recover=1" : "/guide",
    sample: editor + (recovery ? "&" : "?") + "sample=1&lesson=",
  };
}

const subscribe = () => () => {};
const currentLocation = () => window.location.href;
const serverLocation = () => "";

export function useAppLinks() {
  return appLinks(useSyncExternalStore(subscribe, currentLocation, serverLocation));
}
