// Finds big stories that our own feeds do not have, in GDELT's free article
// lists. Trusted outlets decide what counts as a story; every outlet then counts
// towards how big it is. Nothing here costs anything or writes anything.
import { clusterStories } from "./storyClusters";
import type { Candidate } from "./clustering";
import { reportKey } from "./coverageSummary";
import { isExcluded, isOffTopic } from "./ingestFilters";
import { countryForDomain } from "./outletCountries";
import { TRUSTED_DOMAINS } from "./trustedDomains";
import { CoverageMatcher, type WideArticle } from "./wideCoverage";

const MIN_TRUSTED = 2;
const MIN_OUTLETS = 10;
const MIN_COUNTRIES = 5;
const MIN_REPORTS = 5;
const PER_STORY = 12;

export type MissedStory = { headline: string; outlets: number; countries: number; articles: (WideArticle & { country: string | null })[] };

export function findMissedStories(articles: WideArticle[], have: { title: string | null; summary?: string | null; domain: string }[], byDomain: Map<string, string>, limit: number): MissedStory[] {
  const usable = [...new Map(articles.filter((a) => !a.lang && !isExcluded(a.title) && !isOffTopic(a.title)).map((a) => [a.url, a])).values()];
  const seeds = usable.filter((a) => TRUSTED_DOMAINS.has(a.domain));
  const now = new Date().toISOString();
  const groups = clusterStories(seeds.map((a) => ({ id: a.url, title: a.title, summary: a.summary, domain: a.domain, source_country: null, seen_date: a.at ?? now })) as unknown as (Candidate & { id: string })[]);
  const byUrl = new Map(seeds.map((a) => [a.url, a]));
  const targets = groups
    .map((g) => ({ id: g.key, articles: g.candidateIds.map((id) => byUrl.get(id)!) }))
    .filter((t) => new Set(t.articles.map((a) => a.domain)).size >= MIN_TRUSTED);
  if (targets.length === 0) return [];

  const count = (list: WideArticle[]) => {
    const m = new CoverageMatcher(targets, usable.slice(0, 20_000));
    m.add(list);
    return m.results();
  };
  const all = count(usable);
  // Two outlets of our own already on it is enough for our normal grouping to find it.
  const ours = count(have.map((h, i) => ({ title: h.title ?? "", summary: h.summary ?? "", domain: h.domain, url: String(i) })));

  const out: (MissedStory & { reports: number })[] = [];
  for (const t of targets) {
    if ((ours.get(t.id)?.length ?? 0) >= 2) continue;
    const found = (all.get(t.id) ?? []).map((a) => ({ ...a, country: countryForDomain(a.domain) || byDomain.get(a.domain) || null }));
    const reports = new Set(found.map((a) => reportKey(a.title))).size;
    const countries = new Set(found.map((a) => a.country).filter(Boolean)).size;
    if (found.length < MIN_OUTLETS || countries < MIN_COUNTRIES || reports < MIN_REPORTS) continue;
    // Trusted outlets first, then one from each country, never the same report twice.
    const seen = new Set<string>();
    const from = new Set<string>();
    const picked = found.filter((a) => TRUSTED_DOMAINS.has(a.domain)).concat(found.filter((a) => !TRUSTED_DOMAINS.has(a.domain) && a.country && !from.has(a.country) && from.add(a.country)));
    const sources = picked.filter((a) => !seen.has(reportKey(a.title)) && seen.add(reportKey(a.title))).slice(0, PER_STORY);
    if (sources.length < 3 || !TRUSTED_DOMAINS.has(sources[0].domain)) continue;
    out.push({ headline: sources[0].title, outlets: found.length, countries, reports, articles: sources });
  }
  return out.sort((a, b) => b.countries - a.countries || b.reports - a.reports).slice(0, limit).map((o) => ({ headline: o.headline, outlets: o.outlets, countries: o.countries, articles: o.articles }));
}
