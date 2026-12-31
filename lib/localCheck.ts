import type { Terms } from "./foreignTerms";
import { looseTerms } from "./foreignTerms";
import { countryForDomain } from "./outletCountries";
import { stripTokens, type Vec } from "./storyClusters";
import { vector, type Found, type WideArticle } from "./wideCoverage";

// Before the site says nobody in a country ran a story, this looks through that
// country's own outlets for anything even resembling it. The main search is
// strict and capped, which is right for "at least this many outlets" and wrong
// for "none": it once missed every Cuban report on strikes in Havana.
// So this errs the other way. One loose match and the claim is not made.
const MIN_OUTLETS_SEEN = 8; // fewer than this and we cannot see that press well enough to say
const LOOSE = 0.18; // the main search needs 0.42
const KEEP = 5; // likely reports per country handed on to the headline check

// Countries whose main newspapers write in English or one of the languages we
// search. Anywhere else (Hebrew, Persian, Polish, Romanian, Greek...) the few
// outlets we can read are not that country's press, so we never say "none".
const READABLE = new Set([
  "United States", "United Kingdom", "Canada", "Australia", "New Zealand", "Ireland", "India", "Pakistan", "Philippines", "Singapore", "Nigeria", "Kenya", "Ghana", "South Africa",
  "Spain", "Mexico", "Argentina", "Colombia", "Chile", "Peru", "Venezuela", "Cuba", "Ecuador", "Uruguay", "Bolivia", "Panama", "Guatemala", "Dominican Republic",
  "Brazil", "Portugal", "France", "Senegal", "Algeria", "Morocco", "Tunisia", "Germany", "Austria", "Italy", "Russia", "Belarus", "Ukraine", "Turkey",
  "China", "Taiwan", "Hong Kong", "Japan", "South Korea", "Indonesia", "Egypt", "Saudi Arabia", "United Arab Emirates", "Lebanon", "Syria", "Iraq", "Jordan",
]);

export type LocalTarget = { id: string; countries: string[]; articles: { title: string; summary?: string | null }[]; terms?: Terms };

export class LocalCheck {
  private wanted: Set<string>;
  private seen = new Map<string, Map<string, string>>(); // country -> outlet -> language
  private hits = new Map<string, Map<string, Found>>();
  private country = new Map<string, string | null>();
  private idf: ((w: string) => number) | null = null;
  private vectors: Vec[][] = [];
  private foreign: ReturnType<typeof looseTerms>[];
  constructor(private targets: LocalTarget[], private byDomain: Map<string, string>) {
    this.wanted = new Set(targets.flatMap((t) => t.countries));
    this.foreign = targets.map((t) => looseTerms(t.terms ?? {}));
  }
  add(articles: WideArticle[]) {
    if (!this.idf) this.learn(articles.filter((a) => !a.lang));
    for (const a of articles) {
      if (!this.country.has(a.domain)) this.country.set(a.domain, countryForDomain(a.domain) || this.byDomain.get(a.domain) || null);
      const c = this.country.get(a.domain);
      if (!c || !this.wanted.has(c)) continue;
      this.seen.set(c, (this.seen.get(c) ?? new Map()).set(a.domain, a.lang ?? "en"));
      const v = a.lang || !this.idf ? null : vector(a.title, a.summary, this.idf);
      this.targets.forEach((t, i) => {
        if (!t.countries.includes(c)) return;
        const match = v ? Math.max(0, ...this.vectors[i].map((o) => dot(v, o))) : a.lang && this.foreign[i](a) ? 1 : 0;
        if (match < LOOSE) return;
        const key = `${t.id}\n${c}`;
        const map = this.hits.get(key) ?? new Map<string, Found>();
        const old = map.get(a.domain);
        if (!old || old.match < match) map.set(a.domain, { ...a, match });
        this.hits.set(key, map);
      });
    }
  }
  private learn(sample: WideArticle[]) {
    if (!sample.length) return;
    const df = new Map<string, number>();
    for (const s of sample) for (const w of new Set([...stripTokens(s.title), ...stripTokens(s.summary)])) df.set(w, (df.get(w) ?? 0) + 1);
    const idf = (w: string) => Math.log((sample.length + 1) / (df.get(w) ?? 1));
    this.idf = idf;
    this.vectors = this.targets.map((t) => t.articles.slice(0, 8).map((a) => vector(a.title, a.summary, idf)));
  }
  // For each country we could judge: how many of its outlets ran something like
  // this. 0 is the only value that supports "none found".
  result(id: string): { checked: Record<string, number>; likely: Found[] } {
    const t = this.targets.find((x) => x.id === id);
    const checked: Record<string, number> = {};
    const likely: Found[] = [];
    if (!t) return { checked, likely };
    for (const c of t.countries) {
      const list = [...(this.hits.get(`${id}\n${c}`)?.values() ?? [])].sort((a, b) => b.match - a.match);
      likely.push(...list.slice(0, KEEP));
      if (list.length) checked[c] = list.length;
      else if (READABLE.has(c) && this.idf) {
        // Outlets in a language we have no words for cannot count towards "none".
        const langs = [...(this.seen.get(c)?.values() ?? [])];
        const read = langs.filter((l) => l === "en" || Object.hasOwn(t.terms ?? {}, l)).length;
        if (read >= MIN_OUTLETS_SEEN && read >= langs.length * 0.9) checked[c] = 0;
      }
    }
    return { checked, likely };
  }
}

function dot(a: Vec, b: Vec): number {
  let n = 0;
  for (const [w, x] of a) n += x * (b.get(w) ?? 0);
  return n;
}

// Once a country's report has been found it stays found, even after the article
// slides out of the window.
export function mergeChecked(before: Record<string, number> | undefined, now: Record<string, number>): Record<string, number> {
  const out = { ...before };
  for (const [c, n] of Object.entries(now)) out[c] = Math.max(out[c] ?? 0, n);
  return out;
}
