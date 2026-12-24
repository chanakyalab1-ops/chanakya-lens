import type { Story } from "./stories";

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
