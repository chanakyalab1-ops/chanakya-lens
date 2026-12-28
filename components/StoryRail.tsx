import Link from "next/link";
import type { Story } from "@/lib/stories";
import { coverageFinding, storyCoverage } from "@/lib/coverageBar";
import { normDomain } from "@/lib/sourceStats";

export const railShade = ["var(--brand-soft)", "var(--text-on-ink-dim)", "var(--developing)", "var(--border)"];

// PC only: where this story's reporting comes from, kept beside the article as you read.
// Counts only: it says where the sources are, not whether they are right.
export function StoryRail({ story }: { story: Story }) {
  const c = storyCoverage(story);
  if (!c) return null;
  const finding = coverageFinding(story);
  const total = story.sources?.length ?? 0;
  const mapped = (story.sources ?? []).filter((s) => s.sourceCountry).length;
  const outlets = [...new Set((story.sources ?? []).map((s) => normDomain(s.domain)).filter(Boolean))].slice(0, 6);
  return (
    <section aria-label="Where the reporting comes from" className="max-md:hidden rounded-sm border p-4 mb-6" style={{ borderColor: "var(--border)", background: "var(--ink-card)" }}>
      <h2 className="font-mono text-[0.6875rem] uppercase tracking-widest mb-3" style={{ color: "var(--brand-soft)" }}>Where the reporting comes from</h2>
      <div className="flex h-2 w-full overflow-hidden rounded-full gap-px" aria-hidden>
        {c.parts.map((p, i) => <span key={p.country} style={{ width: `${p.pct}%`, background: railShade[i] ?? railShade[3] }} />)}
      </div>
      <ul className="mt-3 space-y-1">
        {c.parts.map((p, i) => (
          <li key={p.country} className="flex items-center gap-2 text-[0.8rem]" style={{ color: "var(--text-body)" }}>
            <span aria-hidden className="h-2 w-2 rounded-full shrink-0" style={{ background: railShade[i] ?? railShade[3] }} />
            <span className="flex-1">{p.country}</span>
            <span className="font-mono text-[0.75rem]" style={{ color: "var(--text-on-ink-dim)" }}>{p.pct}%</span>
          </li>
        ))}
      </ul>
      {finding && <p className="mt-3 text-[0.85rem] font-semibold" style={{ color: "var(--accent-warm)" }}>{finding.text}.</p>}
      <p className="mt-2 text-[0.75rem]" style={{ color: "var(--text-on-ink-dim)" }}>
        {total} sources{mapped < total ? `, ${mapped} with a known country` : ""}
      </p>
      {outlets.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {outlets.map((d) => (
            <Link key={d} href={`/sources/${d}`} className="font-mono text-[0.6875rem] px-2 py-1 rounded border hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--brand-soft)" }}>{d}</Link>
          ))}
        </div>
      )}
      <a href="#sources" className="inline-block mt-3 font-mono text-[0.6875rem] uppercase tracking-wide underline" style={{ color: "var(--brand-soft)" }}>All sources ↓</a>
    </section>
  );
}
