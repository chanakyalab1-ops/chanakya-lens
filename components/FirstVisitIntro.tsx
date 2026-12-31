"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

const KEY = "cl_intro_seen";

// A short "how to read this site" card for brand-new visitors. It shows once,
// only to people who are not signed in, and never comes back after it is closed.
// Nothing is locked behind it.
export default function FirstVisitIntro() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY)) return;
    } catch {
      return; // storage blocked: skip rather than show it on every visit
    }
    let cancelled = false;
    supabaseBrowser()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled && !data.session) setOpen(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!open) return null;

  const close = () => {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      // fine without it
    }
    setOpen(false);
  };

  return (
    <section
      aria-label="How to read Chanakya Lens"
      className="mt-3 rounded-sm border p-4"
      style={{ borderColor: "var(--brand-soft)", background: "var(--surface-strong)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-display font-bold text-[1.05rem] leading-snug" style={{ color: "var(--text-on-ink)" }}>
          World news, traced to how it affects you, and who is reporting it.
        </p>
        <button onClick={close} aria-label="Close this guide" className="shrink-0 font-mono text-[0.75rem] underline" style={{ color: "var(--text-on-ink-dim)" }}>
          Got it
        </button>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3 text-[0.82rem] leading-snug" style={{ color: "var(--text-body)" }}>
        <li className="flex gap-2">
          <span aria-hidden className="mt-1 flex shrink-0 gap-1 h-1.5">
            <i className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--direct)" }} />
            <i className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--possible)" }} />
          </span>
          <span><b>Dots show how it affects you.</b> Direct, likely or possible. Tap a story to see the chain.</span>
        </li>
        <li className="flex gap-2">
          <span aria-hidden className="mt-1.5 flex h-1.5 w-8 shrink-0 overflow-hidden rounded-full gap-px">
            <i className="w-1/2" style={{ background: "var(--reg-americas)" }} />
            <i className="w-1/3" style={{ background: "var(--reg-asia)" }} />
            <i className="flex-1" style={{ background: "var(--reg-europe)" }} />
          </span>
          <span><b>The bar shows where the reporting comes from.</b> A bold line appears when something stands out.</span>
        </li>
        <li className="flex gap-2">
          <span aria-hidden className="mt-0.5 h-fit shrink-0 self-start whitespace-nowrap rounded-full border px-1.5 py-px font-mono text-[0.625rem] uppercase leading-none" style={{ borderColor: "var(--brand-soft)", color: "var(--brand-soft)" }}>Off-Lens</span>
          <span><b>Off-Lens is about who is telling the story.</b> Mostly outlets from somewhere else, or none we could find from the place it is about.</span>
        </li>
      </ul>
    </section>
  );
}
