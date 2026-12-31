import type { Story } from "@/lib/stories";
import { coverageFinding, REGION_COLOR, storyReach, type Reach } from "@/lib/coverageBar";

// The coloured strip: which regions the outlets are in.
export function RegionBar({ reach, className = "h-1.5" }: { reach: Reach; className?: string }) {
  return (
    <span className={`flex w-full overflow-hidden rounded-full gap-0.5 ${className}`} role="img" aria-label={`Outlets by region: ${reach.regions.map((r) => `${r.region} ${r.n}`).join(", ")}`}>
      {reach.regions.map((r) => <span key={r.region} style={{ flexGrow: r.n, flexBasis: 0, minWidth: 2, background: REGION_COLOR[r.region] }} />)}
    </span>
  );
}

export function RegionKey({ reach, color = "var(--text-body)" }: { reach: Reach; color?: string }) {
  return (
    <span className="flex flex-wrap gap-x-3.5 gap-y-1 text-[0.78rem]" style={{ color }} aria-hidden>
      {reach.regions.map((r) => (
        <span key={r.region} className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[2px]" style={{ background: REGION_COLOR[r.region] }} />
          {r.region} {r.n}
        </span>
      ))}
    </span>
  );
}

const noun = (reach: Reach) => (reach.wide ? "outlets" : "sources");
export const reachText = (reach: Reach) => `${reach.outlets} ${noun(reach)} · ${reach.countries} countries`;

// Under a headline: the finding in bold, a bar, then the counts. With nothing
// worth saying it is only the quiet line of counts.
export function CoverageLines({ story, bar = true, color = "var(--brand-soft)", dim = "var(--text-on-ink-dim)" }: { story: Story; bar?: boolean; color?: string; dim?: string }) {
  const reach = storyReach(story);
  if (!reach) return null;
  const f = coverageFinding(story);
  return (
    <span className="block mt-1">
      {f && <span className="block font-semibold text-[0.875rem] leading-snug" style={{ color }}>{f.text}</span>}
      <span className={`flex items-center gap-2.5 whitespace-nowrap text-[0.75rem] ${f ? "mt-1.5" : "mt-0.5"}`} style={{ color: dim }}>
        {f && bar && <span className="w-24 min-w-0 shrink"><RegionBar reach={reach} className="h-1.5" /></span>}
        <span>{f && f.kind !== "lopsided" ? `Across ${reach.countries} countries` : reachText(reach)}</span>
      </span>
    </span>
  );
}
