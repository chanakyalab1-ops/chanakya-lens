import type { Story } from "./stories";
import { regionOfCountry } from "./regions";

export type CoverageShare = { country: string; pct: number };
export type Coverage = { sources: number; countries: number; parts: CoverageShare[] };

// Where a story's reporting comes from, by country. Needs 3+ sources from
// 2+ countries to be worth showing; fewer is not a comparison.
export function storyCoverage(story: Pick<Story, "sources">, maxParts = 3): Coverage | null {
  const counts = new Map<string, number>();
  let total = 0;
  for (const s of story.sources ?? []) {
    if (!s.sourceCountry) continue;
    counts.set(s.sourceCountry, (counts.get(s.sourceCountry) ?? 0) + 1);
    total += 1;
  }
  if (total < 3 || counts.size < 2) return null;
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = sorted.slice(0, maxParts);
  const parts: CoverageShare[] = top.map(([country, n]) => ({ country, pct: Math.round((n / total) * 100) }));
  const rest = sorted.slice(maxParts).reduce((n, [, c]) => n + c, 0);
  if (rest > 0) parts.push({ country: "Others", pct: Math.max(1, 100 - parts.reduce((n, p) => n + p.pct, 0)) });
  return { sources: total, countries: counts.size, parts };
}

export function coverageLabel(c: Coverage): string {
  return c.parts.map((p) => `${p.country} ${p.pct}%`).join(", ");
}

// text: the full sentence (story page). short: the same finding in few words (cards).
export type CoverageFinding = { kind: "silent" | "lopsided"; text: string; short: string };

const FROM: Record<string, string> = { "Middle East": "the Middle East", Americas: "the Americas" };

// One plain sentence when the sourcing says something worth knowing, otherwise nothing.
// Rules, first match wins, all counted on sources with a known country (5 or more of them):
//   silent:   the story is about a country and none of the mapped sources are from it
//   lopsided: 60% or more of the mapped sources are from one region
// Counts only; it says where the reporting comes from, never whether it is right.
export function coverageFinding(story: Pick<Story, "sources" | "subjectCountries" | "offLensCountries">): CoverageFinding | null {
  const sources = story.sources ?? [];
  const mapped = sources.filter((s) => !!s.sourceCountry);
  if (mapped.length < 5) return null;
  const countries = new Set(mapped.map((s) => s.sourceCountry!.toLowerCase()));
  if (countries.size < 2) return null;
  const of = sources.length > mapped.length ? "mapped sources" : "sources";

  for (const c of (story.subjectCountries ?? []).slice(0, 3)) {
    if (!regionOfCountry(c)) continue;
    // The wider search found an outlet there, so the country is not silent.
    if (Object.keys(story.offLensCountries ?? {}).some((x) => x.toLowerCase() === c.toLowerCase())) continue;
    if (!countries.has(c.toLowerCase())) return { kind: "silent", text: `None of the ${mapped.length} ${of} are from ${c}`, short: `${c} not in the sources` };
  }

  const byRegion = new Map<string, number>();
  for (const s of mapped) {
    const r = regionOfCountry(s.sourceCountry!);
    if (r) byRegion.set(r, (byRegion.get(r) ?? 0) + 1);
  }
  const [region, n] = [...byRegion.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (region && n / mapped.length >= 0.6) return { kind: "lopsided", text: `${n} of ${mapped.length} ${of} are from ${FROM[region] ?? region}`, short: `${n} of ${mapped.length} sources from ${FROM[region] ?? region}` };
  return null;
}
