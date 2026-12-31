"use client";
import { useState } from "react";

// Phone only: a strip that stays under the top bar while reading. Tapping it
// opens the coverage panel; choosing a link inside closes it again.
export function CoverageSheet({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden sticky top-11 z-10 -mx-4 mb-5">
      <button type="button" aria-expanded={open} aria-controls="coverage-sheet" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left" style={{ background: "#101830", color: "#fff" }}>
        <span className="min-w-0">
          <span className="block font-semibold text-[0.92rem] leading-snug">{title}</span>
          <span className="block text-[0.75rem]" style={{ color: "#A9B4D2" }}>Who&apos;s covering this · tap to {open ? "close" : "open"}</span>
        </span>
        <span aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      {open && (
        <div id="coverage-sheet" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }} className="absolute inset-x-0 top-full max-h-[65vh] overflow-y-auto border-b px-4 py-4 shadow-2xl" style={{ background: "var(--ink-card)", borderColor: "var(--border)" }}>
          {children}
        </div>
      )}
    </div>
  );
}
