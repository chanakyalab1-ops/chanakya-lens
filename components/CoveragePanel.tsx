import type { Story } from "@/lib/stories";
import { coverageFinding, storyReach } from "@/lib/coverageBar";
import { RegionBar, RegionKey } from "@/components/CoverageBits";

const TOP = 6;
const label = "font-mono text-[0.6875rem] uppercase tracking-widest mb-2";

// Who ran this story and who we could not find, by country.
export function CoveragePanel({ story }: { story: Story }) {
  const reach = storyReach(story);
  const used = story.sources?.length ?? 0;
  if (!reach && !used) return null;
  const dim = { color: "var(--text-on-ink-dim)" };
  if (!reach) {
    return <p className="text-[0.85rem]" style={dim}>This story uses {used} {used === 1 ? "source" : "sources"}. That is too few to compare who is covering it.</p>;
  }
  const finding = coverageFinding(story);
  const noun = reach.wide ? "outlets" : "sources";
  const most = reach.byCountry[0][1];
  return (
    <div className="space-y-5">
      <div>
        <h3 className={label} style={dim}>Who&apos;s covering it</h3>
        <p className="font-display font-bold text-[1.35rem] leading-tight mb-2.5">{reach.outlets} {noun} in {reach.countries} countries</p>
        <RegionBar reach={reach} className="h-2.5" />
        <div className="mt-2.5"><RegionKey reach={reach} /></div>
      </div>

      {finding?.kind === "silent" && (
        <div>
          <h3 className={label} style={dim}>Who&apos;s missing</h3>
          <ul className="space-y-1.5">
            {finding.missing.map((c) => (
              <li key={c} className="flex items-center justify-between gap-3 font-semibold text-[0.95rem]">
                {c}
                <span className="rounded-full px-2.5 py-0.5 text-[0.75rem]" style={{ background: "#101830", color: "#8FDCE8" }}>0 {noun}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[0.75rem] leading-snug" style={dim}>It may have been covered there by an outlet we did not find.</p>
        </div>
      )}
      {finding && finding.kind !== "silent" && <p className="font-semibold text-[0.95rem]">{finding.text}</p>}

      <div>
        <h3 className={label} style={dim}>Most {noun} from</h3>
        <ul className="space-y-2">
          {reach.byCountry.slice(0, TOP).map(([c, n]) => (
            <li key={c} className="grid grid-cols-[7.5rem_1fr_2.25rem] items-center gap-2.5 text-[0.85rem]">
              <span className="truncate">{c}</span>
              <span className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--border)" }}>
                <span className="block h-full rounded-full" style={{ width: `${(n / most) * 100}%`, background: "var(--brand-soft)" }} />
              </span>
              <span className="text-right" style={dim}>{n}</span>
            </li>
          ))}
        </ul>
        {reach.countries > TOP && <p className="mt-2 text-[0.75rem]" style={dim}>and {reach.countries - TOP} more countries</p>}
      </div>

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.85rem]">
        <a href={story.coverage ? "#coverage" : "#sources"} className="font-semibold hover:underline" style={{ color: "var(--brand-soft)" }}>See the {story.coverage ? "outlets" : "sources"} →</a>
        <a href="/how-we-rate" className="underline" style={dim}>How to read this</a>
      </p>
    </div>
  );
}
