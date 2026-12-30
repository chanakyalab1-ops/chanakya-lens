"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { BLIND_SPOT_PICKS, type BlindSpot } from "@/lib/blindSpots";

const KEY = "cl_blindspot_pick";

// Stories the reader's own region's outlets did not report, from the same outlet-country data Off-Lens uses.
const EVENT = "cl-blindspot-pick";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(EVENT, cb); };
};
const read = () => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && BLIND_SPOT_PICKS.some((p) => p.id === saved)) return saved;
  } catch {}
  return "india";
};

export default function BlindSpots({ data }: { data: Record<string, BlindSpot[]> }) {
  const pick = useSyncExternalStore(subscribe, read, () => "india");
  const choose = (id: string) => {
    try { localStorage.setItem(KEY, id); } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  const current = BLIND_SPOT_PICKS.find((p) => p.id === pick) ?? BLIND_SPOT_PICKS[0];
  const items = data[current.id] ?? [];
  if (Object.values(data).every((v) => v.length === 0)) return null;

  return (
    <section aria-labelledby="blind-spots" className="mt-6 rounded-sm border p-4" style={{ borderColor: "var(--border)", background: "var(--surface-strong)" }}>
      <h2 id="blind-spots" className="font-display font-bold text-lg" style={{ color: "var(--accent-warm)" }}>Off-Lens: not seen in your region this week</h2>
      <p className="text-[0.8rem] mt-1 mb-3" style={{ color: "var(--text-on-ink-dim)" }}>
        Pick where you read from. Several outlets reported these stories, but we found none from there. We do not track every outlet.
      </p>
      <div role="group" aria-label="Where you read from" className="flex flex-wrap gap-2 mb-3">
        {BLIND_SPOT_PICKS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === current.id}
            onClick={() => choose(p.id)}
            className="font-mono text-[0.72rem] rounded-full border px-3.5 py-1.5"
            style={p.id === current.id ? { background: "var(--text-on-ink)", color: "var(--paper)", borderColor: "var(--text-on-ink)" } : { borderColor: "var(--border)", color: "var(--text-body)" }}
          >
            {p.label}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="text-[0.85rem]" style={{ color: "var(--text-on-ink-dim)" }}>Nothing this week: outlets from {current.label} covered every story we tracked.</p>
      ) : (
        <ul>
          {items.map((s, i) => (
            <li key={s.slug} className={i > 0 ? "border-t" : undefined} style={{ borderColor: "var(--border)" }}>
              <Link prefetch={false} href={`/story/${s.slug}`} className="block py-2.5 hover:opacity-80">
                <span className="block font-display font-bold text-[0.98rem] leading-tight">{s.headline}</span>
                <span className="block font-mono text-[0.6875rem] mt-1" style={{ color: "var(--accent-warm)" }}>
                  None of the {s.known} outlets we found are from {current.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/off-lens" className="inline-block mt-2 font-mono text-[0.6875rem] uppercase tracking-wide underline" style={{ color: "var(--brand-soft)" }}>How Off-Lens works</Link>
    </section>
  );
}
