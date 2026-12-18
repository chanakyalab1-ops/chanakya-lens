"use client";

import { useSyncExternalStore } from "react";

const CITIES: { name: string; zone: string }[] = [
  { name: "Delhi", zone: "Asia/Kolkata" },
  { name: "Washington", zone: "America/New_York" },
  { name: "Brussels", zone: "Europe/Brussels" },
  { name: "Moscow", zone: "Europe/Moscow" },
  { name: "Riyadh", zone: "Asia/Riyadh" },
  { name: "Beijing", zone: "Asia/Shanghai" },
];

function timeIn(zone: string, now: Date): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zone }).format(now);
  } catch {
    return "";
  }
}

// Local times in the capitals this site follows. Drawn in the browser so the cached home page never shows a stale time.
const STEP = 30000;
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, STEP);
  return () => clearInterval(id);
};
// Rounded so the value only changes every 30 seconds; 0 on the server, so nothing is drawn until the browser knows the time.
const snapshot = () => Math.floor(Date.now() / STEP) * STEP;
const serverSnapshot = () => 0;

export default function WorldClocks() {
  const t = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const now = t ? new Date(t) : null;
  if (!now) return <div className="h-8" aria-hidden="true" />;
  return (
    <div role="group" aria-label="Local times" className="max-w-7xl mx-auto px-4 pt-2 flex items-center gap-4 overflow-x-auto no-scrollbar font-mono text-[0.6875rem] whitespace-nowrap" style={{ color: "var(--text-on-ink-dim)" }}>
      {CITIES.map((c) => (
        <span key={c.name} className="shrink-0">
          <span className="uppercase tracking-wide">{c.name}</span> <span style={{ color: "var(--text-body)" }}>{timeIn(c.zone, now)}</span>
        </span>
      ))}
    </div>
  );
}
