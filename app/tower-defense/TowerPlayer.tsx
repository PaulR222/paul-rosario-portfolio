"use client";

import { useEffect, useRef } from "react";
import { loadRecords, mergeRecords, recordsKey } from "../../src/lib/tower-records";

const progressKey = "fold-wars-v149-progress"; // read-only migration
const winsKey = "fold-wars-v149-wins";

function validWins(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value < 2 ** 24;
}

function loadWins() {
  const mask = Number(localStorage.getItem(winsKey));
  return validWins(mask) ? mask : 0;
}

// The sandbox has no storage access. Only exchange progress and numeric bests
// with this specific frame, never any credentials or other browser data.
export function TowerPlayer() {
  const frame = useRef<HTMLIFrameElement>(null);

  function restore() {
    frame.current?.contentWindow?.postMessage({ type: "fold-wars:records", records: loadRecords() }, "*");
    try {
      const old = Number(localStorage.getItem(progressKey));
      const cleared = Number.isInteger(old) && old > 0 && old <= 24 ? old : 0;
      frame.current?.contentWindow?.postMessage({ type: "fold-wars:restore", cleared, wins: loadWins() }, "*");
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
      const { wins } = event.data;
      if (!validWins(wins)) return;
      try {
        localStorage.setItem(winsKey, String(loadWins() | wins));
      } catch { /* Browsers may disallow local storage. */ }
    }

    window.addEventListener("message", receive);
    restore();
    return () => window.removeEventListener("message", receive);
  }, []);

  return <iframe ref={frame} src="/tower-defense/play" title="Tower Defense" sandbox="allow-scripts"
    referrerPolicy="no-referrer" allowFullScreen onLoad={restore} />;
}
