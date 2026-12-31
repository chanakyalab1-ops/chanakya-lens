import { countryForDomain } from "./outletCountries";
import type { Found } from "./wideCoverage";

export type CoverageItem = { title: string; url: string; domain: string; country: string | null };
// `reports` counts different headlines: many outlets reprint one agency story,
// so the outlet count alone would overstate how much separate reporting exists.
export type StoryCoverage = { outlets: number; reports: number; countries: Record<string, number>; items: CoverageItem[]; at: string; verdicts?: Record<string, 0 | 1> };

const MAX_ITEMS = 60;

// "Truce begins | KTVX News" and "Truce begins - The Sun" are the same report.
export const reportKey = (title: string) => title.split(/\s[|–—-]\s/)[0].toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 70);

export function summarise(found: Found[], byDomain: Map<string, string>, at: string): StoryCoverage {
  const countries: Record<string, number> = {};
  const seen = new Set<string>();
  const originals: CoverageItem[] = [];
  const copies: CoverageItem[] = [];
  for (const f of found) {
    const country = countryForDomain(f.domain) || byDomain.get(f.domain) || null;
    if (country) countries[country] = (countries[country] ?? 0) + 1;
    const key = reportKey(f.title);
    const item = { title: f.title.slice(0, 160), url: f.url, domain: f.domain, country };
    if (seen.has(key)) copies.push(item);
    else {
      seen.add(key);
      originals.push(item);
    }
  }
  // One outlet from every country first, then other separate reports, then copies.
  const shown = new Set<string>();
  const first = [...originals, ...copies].filter((i) => i.country && !shown.has(i.country) && shown.add(i.country));
  const items = [...new Set([...first, ...originals, ...copies])].slice(0, MAX_ITEMS);
  return { outlets: found.length, reports: seen.size, countries, items, at };
}
