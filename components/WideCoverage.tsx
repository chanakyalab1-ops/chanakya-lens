import { storyReach } from "@/lib/coverageBar";
import type { StoryCoverage } from "@/lib/coverageSummary";

const FIRST = 8;

// Every outlet we found running the story. Kept apart from the sources, because
// these were counted, not used to write the story.
export function WideCoverage({ coverage }: { coverage: StoryCoverage }) {
  const { outlets, reports, items } = coverage;
  // The same count as everywhere else on the site: outlets with a known country.
  const reach = storyReach({ offLensCountries: coverage.countries });
  const unplaced = reach ? outlets - reach.outlets : 0;
  const row = (i: StoryCoverage["items"][number]) => (
    <a key={i.url} href={i.url} target="_blank" rel="noreferrer nofollow" className="block py-2 border-b hover:opacity-80 md:flex md:items-baseline md:justify-between md:gap-3" style={{ borderColor: "var(--border)" }}>
      <span className="block text-[0.85rem] leading-snug md:truncate" style={{ color: "var(--text-body)" }} lang={i.lang} dir={i.lang ? "auto" : undefined}>{i.title}</span>
      <span className="block mt-0.5 md:mt-0 font-mono text-[0.6875rem] shrink-0" style={{ color: "var(--text-on-ink-dim)" }}>{i.domain}{i.country ? ` · ${i.country}` : ""}</span>
    </a>
  );
  return (
    <section id="coverage" className="mt-9 md:mt-2 md:max-w-[42rem] scroll-mt-32">
      <h2 className="font-display font-bold uppercase tracking-wide text-lg mb-1" style={{ color: "var(--brand-soft)" }}>Also covered by</h2>
      <p className="text-[0.85rem] mb-3" style={{ color: "var(--text-body)" }}>
        We found <strong style={{ color: "var(--text-on-ink)" }}>{reach?.outlets ?? outlets} outlets</strong>
        {reach ? ` in ${reach.countries} countries` : ""}{coverage.languages ? ` and ${coverage.languages} languages` : ""} running this story, and {reports} different {reports === 1 ? "headline" : "headlines"} in all.
        {reports < outlets && " The rest reprint the same reports."}
        {unplaced > 0 && ` Another ${unplaced} ran it too, but we could not confirm their country, so they are left out of the count.`}
      </p>
      <div>{items.slice(0, FIRST).map(row)}</div>
      {items.length > FIRST && (
        <details>
          <summary className="cursor-pointer font-mono text-[0.6875rem] uppercase tracking-wide py-2.5 hover:opacity-80" style={{ color: "var(--brand-soft)" }}>
            Show {items.length - FIRST} more
          </summary>
          {items.slice(FIRST).map(row)}
        </details>
      )}
      <p className="text-[0.6875rem] mt-2" style={{ color: "var(--text-on-ink-dim)" }}>
        {coverage.languages ? "Matched" : "English-language outlets, matched"} automatically by headline, so a few may be off.
        {items.length < outlets ? ` Showing ${items.length}.` : ""} Article data from{" "}
        <a href="https://www.gdeltproject.org/" target="_blank" rel="noreferrer" className="underline">the GDELT Project</a>.
      </p>
    </section>
  );
}
