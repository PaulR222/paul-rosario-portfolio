"use client";

import { useEffect, useRef } from "react";
import { loadRecords, mergeRecords, recordsKey } from "../../src/lib/tower-records";

const progressKey = "fold-wars-v149-progress";

// The sandbox has no storage access. Only exchange progress and numeric bests
// with this specific frame, never any credentials or other browser data.
export function TowerPlayer() {
  const frame = useRef<HTMLIFrameElement>(null);

  function restore() {
    frame.current?.contentWindow?.postMessage({ type: "fold-wars:records", records: loadRecords() }, "*");
    try {
      const cleared = Number(localStorage.getItem(progressKey));
      if (Number.isInteger(cleared) && cleared > 0 && cleared <= 24) {
        frame.current?.contentWindow?.postMessage({ type: "fold-wars:restore", cleared }, "*");
      }
    } catch { /* Progress lasts for this session when storage is disabled. */ }
  }

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (!frame.current || event.source !== frame.current.contentWindow || event.origin !== "null") return;
      if (event.data?.type === "fold-wars:ready") return restore();
      if (event.data?.type === "fold-wars:record") {
        const records = mergeRecords(loadRecords(), event.data.records);
        try { localStorage.setItem(recordsKey, JSON.stringify(records)); }
        catch { /* The running game retains its in-memory bests. */ }
        return;
      }
      if (event.data?.type !== "fold-wars:save") return;
      const { cleared } = event.data;
      if (!Number.isInteger(cleared) || cleared < 1 || cleared > 24) return;
      try {
        if (cleared > Number(localStorage.getItem(progressKey))) localStorage.setItem(progressKey, String(cleared));
      } catch { /* Browsers may disallow local storage. */ }
    }

    window.addEventListener("message", receive);
    restore();
    return () => window.removeEventListener("message", receive);
  }, []);

  return <iframe ref={frame} src="/tower-defense/play" title="Fold Wars" sandbox="allow-scripts"
    referrerPolicy="no-referrer" allowFullScreen onLoad={restore} />;
}
