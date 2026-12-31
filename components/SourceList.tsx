"use client";
import { useState } from "react";
import { REGION_COLOR, regionFor, type RegionName } from "@/lib/coverageBar";
import { groupSources } from "@/lib/groupSources";

type Source = { url: string; title: string; domain: string; sourceCountry: string | null };
const SHOWN = 6;
const region = (s: Source): RegionName => (s.sourceCountry ? regionFor(s.sourceCountry) : "Other");

// The reports behind a story, one row per report, with a filter by region.
export function SourceList({ sources }: { sources: Source[] }) {
  const [pick, setPick] = useState<RegionName | null>(null);
  const [all, setAll] = useState(false);
  const counts = new Map<RegionName, number>();
  for (const s of sources) counts.set(region(s), (counts.get(region(s)) ?? 0) + 1);
  const groups = groupSources(pick ? sources.filter((s) => region(s) === pick) : sources);
  const chip = (name: RegionName | null, text: string) => (
    <button key={text} type="button" aria-pressed={pick === name} onClick={() => { setPick(name); setAll(false); }} className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.78rem]" style={pick === name ? { background: "var(--text-on-ink)", color: "var(--ink)", borderColor: "var(--text-on-ink)" } : { borderColor: "var(--border)", color: "var(--text-body)" }}>
      {name && <span className="h-2 w-2 rounded-[2px]" style={{ background: REGION_COLOR[name] }} />}
      {text}
    </button>
  );
  return (
    <>
      {counts.size > 1 && sources.length >= 4 && (
        <div role="group" aria-label="Filter sources by region" className="flex flex-wrap gap-2 mb-4">
          {chip(null, `All ${sources.length}`)}
          {[...counts].sort((a, b) => b[1] - a[1]).map(([r, n]) => chip(r, `${r} ${n}`))}
        </div>
      )}
      <div className="space-y-2">
        {groups.slice(0, all ? undefined : SHOWN).map((g) => (
          <div key={g.url} className="rounded-sm border" style={{ borderColor: "var(--border)" }}>
            <a href={g.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 p-3 hover:opacity-80">
              <span className="text-[0.85rem] truncate" style={{ color: "var(--text-body)" }}>{g.title}</span>
              <span className="font-mono text-[0.6875rem] uppercase tracking-wide shrink-0" style={{ color: "var(--text-on-ink-dim)" }}>{g.label}</span>
            </a>
            {g.others.length > 0 && (
              <details className="px-3 pb-2.5">
                <summary className="cursor-pointer font-mono text-[0.6875rem] uppercase tracking-wide hover:opacity-80" style={{ color: "var(--brand-soft)" }}>
                  +{g.others.length} {g.others.length === 1 ? "outlet" : "outlets"} ran the same report
                </summary>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {g.others.map((o) => (
                    <a key={o.url} href={o.url} target="_blank" rel="noreferrer" className="font-mono text-[0.6875rem] px-2 py-1 rounded border hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--text-on-ink-dim)" }}>
                      {o.domain.replace("www.", "")}
                    </a>
                  ))}
                </div>
              </details>
            )}
          </div>
        ))}
      </div>
      {!all && groups.length > SHOWN && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 py-2 font-mono text-[0.6875rem] uppercase tracking-wide hover:opacity-80" style={{ color: "var(--brand-soft)" }}>
          Show {groups.length - SHOWN} more {groups.length - SHOWN === 1 ? "source" : "sources"}
        </button>
      )}
    </>
  );
}
