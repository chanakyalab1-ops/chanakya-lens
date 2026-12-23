import type { Story } from "./stories";

// Coverage facts about each outlet, counted from our own stories. These are
// counts of what we cited, not a judgement of accuracy.
export type OutletStat = {
  domain: string;
  country: string | null;
  stories: number;
  // Stories where this was the only outlet we cited.
  soleSource: number;
  roles: { primary: number; local: number; international: number; source: number };
  topCategories: [string, number][];
  subjectCountries: [string, number][];
  lastSeen: string;
  slugs: string[]; // newest first
};

export function normDomain(d: string): string {
  return d.trim().toLowerCase().replace(/^www\./, "");
}

export function outletStats(stories: Story[]): OutletStat[] {
  type Acc = {
    domain: string; country: string | null; slugs: Map<string, string>; sole: number;
    roles: OutletStat["roles"]; cats: Map<string, number>; subj: Map<string, number>; last: string;
  };
  const map = new Map<string, Acc>();
  for (const s of stories) {
    const domains = new Set((s.sources ?? []).map((x) => normDomain(x.domain)).filter(Boolean));
    const seen = new Set<string>();
    for (const src of s.sources ?? []) {
      const d = normDomain(src.domain);
      if (!d) continue;
      let a = map.get(d);
      if (!a) {
        a = { domain: d, country: null, slugs: new Map(), sole: 0, roles: { primary: 0, local: 0, international: 0, source: 0 }, cats: new Map(), subj: new Map(), last: "" };
        map.set(d, a);
      }
      if (!a.country && src.sourceCountry) a.country = src.sourceCountry;
      if (src.role in a.roles) a.roles[src.role] += 1;
      if (seen.has(d)) continue; // count a story once per outlet
      seen.add(d);
      a.slugs.set(s.slug, s.publishedAt);
      if (domains.size === 1) a.sole += 1;
      if (s.category) a.cats.set(s.category, (a.cats.get(s.category) ?? 0) + 1);
      for (const c of s.subjectCountries ?? []) a.subj.set(c, (a.subj.get(c) ?? 0) + 1);
      if (s.publishedAt > a.last) a.last = s.publishedAt;
    }
  }
  const top = (m: Map<string, number>, n: number) => [...m.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, n);
  return [...map.values()]
    .map((a) => ({
      domain: a.domain,
      country: a.country,
      stories: a.slugs.size,
      soleSource: a.sole,
      roles: a.roles,
      topCategories: top(a.cats, 4),
      subjectCountries: top(a.subj, 6),
      lastSeen: a.last,
      slugs: [...a.slugs.entries()].sort((x, y) => (x[1] < y[1] ? 1 : -1)).map(([slug]) => slug),
    }))
    .sort((x, y) => y.stories - x.stories || x.domain.localeCompare(y.domain));
}
