"use client";

import { useCallback, useEffect, useRef } from "react";
import { isArchiveFilename } from "../../lib/brand";
import { askConfirm, isDesktopApp, showError } from "../../lib/platform";

interface FileLaunch {
  files: readonly FileSystemFileHandle[];
}

interface FileLaunchWindow extends Window {
  launchQueue?: { setConsumer: (consumer: (launch: FileLaunch) => void) => void };
}

// Installed web apps can receive a second launch while a project is still
// hydrating. Register once and serialize deliveries against the latest edit.
export function useProjectLaunch(
  hasPhoto: boolean,
  openProject: (file: File) => Promise<boolean>,
  checkpoint: () => Promise<boolean>,
  exporting: boolean,
) {
  const active = useRef({ hasPhoto, openProject, checkpoint, exporting });
  useEffect(() => { active.current = { hasPhoto, openProject, checkpoint, exporting }; });
  const pending = useRef(Promise.resolve());
  const mounted = useRef(false);
  const receive = useCallback((getFile: () => Promise<File>) => {
    pending.current = pending.current.then(async () => {
      if (!mounted.current) return;
      const file = await getFile();
      if (!mounted.current) return;
      if (active.current.exporting) {
        await showError("Close the export window before opening another project.");
        return;
      }
      if (active.current.hasPhoto) {
        if (!await active.current.checkpoint()) {
          if (mounted.current) await showError("Your edit is still open. Silvergrain couldn’t confirm the latest local save. Use Save as Project before opening another file.");
          return;
        }
        if (!mounted.current || !await askConfirm("Open “" + file.name + "” in place of your current edit? Cancel to save a project first.")) return;
      }
      if (mounted.current && await active.current.openProject(file)) active.current.hasPhoto = true;
    }).catch(async () => {
      if (mounted.current) await showError("Silvergrain couldn’t read the file. Use Open Project and choose it again.");
    });
  }, []);
  useEffect(() => {
    mounted.current = true;
    const queue = (window as FileLaunchWindow).launchQueue;
    if (!isDesktopApp() && queue?.setConsumer) {
      queue.setConsumer(({ files }) => {
        if (!mounted.current || !files?.length) return;
        if (files.length !== 1 || !isArchiveFilename(files[0].name)) {
          void showError("Open one Silvergrain project at a time. Choose a .silvergrain, .etch or .intaglio file.");
          return;
        }
        receive(() => files[0].getFile());
      });
    }
    return () => { mounted.current = false; };
  }, [receive]);
  return receive;
}
