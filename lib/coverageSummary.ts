import { countryForDomain } from "./outletCountries";
import type { Terms } from "./foreignTerms";
import type { Found } from "./wideCoverage";

export type CoverageItem = { title: string; url: string; domain: string; country: string | null; lang?: string };
// `reports` counts different headlines: many outlets reprint one agency story,
// so the outlet count alone would overstate how much separate reporting exists.
// `checked` holds the lib/localCheck answer per subject country: 0 means looked and found nothing.
export type StoryCoverage = { outlets: number; reports: number; countries: Record<string, number>; items: CoverageItem[]; at: string; verdicts?: Record<string, 0 | 1>; terms?: Terms; languages?: number; checked?: Record<string, number> };

const MAX_ITEMS = 60;
// Places kept for outlets in other languages, listed after the English ones.
const MAX_FOREIGN = 25;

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
    const item = { title: f.title.slice(0, 160), url: f.url, domain: f.domain, country, ...(f.lang ? { lang: f.lang } : {}) };
    if (seen.has(key)) copies.push(item);
    else {
      seen.add(key);
      originals.push(item);
    }
  }
  // One outlet from every country first, then other separate reports, then copies.
  const pick = (foreign: boolean) => {
    const shown = new Set<string>();
    const [o, c] = [originals, copies].map((l) => l.filter((i) => !!i.lang === foreign));
    const first = [...o, ...c].filter((i) => i.country && !shown.has(i.country) && shown.add(i.country));
    return [...new Set([...first, ...o, ...c])];
  };
  const foreign = pick(true).slice(0, MAX_FOREIGN);
  const items = [...pick(false).slice(0, MAX_ITEMS - foreign.length), ...foreign];
  const languages = new Set(found.map((f) => (f.lang ?? "en").split("-")[0])).size;
  return { outlets: found.length, reports: seen.size, countries, items, at, ...(languages > 1 ? { languages } : {}) };
}
