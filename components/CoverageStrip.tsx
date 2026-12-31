"use client";

import { useEffect, useState } from "react";

const shade = ["var(--brand-soft)", "var(--text-on-ink-dim)", "var(--developing)", "var(--border)"];

// A thin strip saying where the reporting comes from: above the tab bar on phones, along the
// bottom of the screen on PC. Tap to jump to the full sources; it steps aside once they are on screen.
export function CoverageStrip({ parts, text, sources, outlets }: { parts: { country: string; pct: number }[]; text: string; sources: number; outlets?: number }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = document.getElementById("sources");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHidden(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  if (hidden) return null;
  return (
    <a
      href="#sources"
      className="fixed left-0 right-0 z-40 flex items-center gap-2 border-t px-4 h-9 backdrop-blur bottom-[calc(58px+env(safe-area-inset-bottom))] md:bottom-0 md:justify-center"
      style={{ background: "var(--overlay)", borderColor: "var(--border)" }}
      aria-label={`Where the reporting comes from: ${text}. Go to the sources.`}
    >
      <span className="flex h-1.5 w-12 overflow-hidden rounded-full gap-px shrink-0" aria-hidden>
        {parts.map((p, i) => <span key={p.country} style={{ width: `${p.pct}%`, background: shade[i] ?? shade[3] }} />)}
      </span>
      <span className="flex-1 md:flex-none md:max-w-[60ch] truncate font-mono text-[0.6875rem]" style={{ color: "var(--text-on-ink)" }}>{text}</span>
      <span className="font-mono text-[0.6875rem] uppercase shrink-0" style={{ color: "var(--brand-soft)" }}>{outlets && outlets > sources ? `${outlets} outlets` : `${sources} sources`} ↓</span>
    </a>
  );
}
