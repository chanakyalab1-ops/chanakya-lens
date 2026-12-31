// Gives the stories in our own pool more outlets, from GDELT's free article
// lists. Our feeds rarely miss a big story, but often have it from one or two
// outlets only, which is too few to write from. Pure: reads and writes nothing.
import { topicOf } from "./categoryGuess";
import type { Candidate } from "./clustering";
import { reportKey } from "./coverageSummary";
import { isExcluded } from "./ingestFilters";
import { countryForDomain } from "./outletCountries";
import { clusterStories } from "./storyClusters";
import { TRUSTED_DOMAINS } from "./trustedDomains";
import { CoverageMatcher, type WideArticle } from "./wideCoverage";

// As many as the writer is given (see submitGroups).
const FULL = 12;
const MIN_AFTER = 3;

export type PoolRow = { id: string; url: string; title: string | null; summary: string | null; domain: string; source_country: string | null; seen_date: string | null };
export type NewCandidate = { url: string; title: string; domain: string; source_country: string | null; seen_date: string; tone: number; query_tag: string; summary: string | null };

export function toCandidate(a: WideArticle, country: string | null, now = Date.now()): NewCandidate {
  const at = a.at ? Date.parse(a.at) : NaN;
  return { url: a.url, title: a.title.slice(0, 300), domain: a.domain, source_country: country, seen_date: new Date(Number.isFinite(at) ? Math.min(at, now) : now).toISOString(), tone: 0, query_tag: "gdelt", summary: a.summary || null };
}

export function findMoreSources(pool: PoolRow[], articles: WideArticle[], byDomain: Map<string, string>, maxStories: number): { stories: number; rows: NewCandidate[] } {
  const rows = pool.filter((r): r is PoolRow & { title: string } => !!r.title?.trim());
  const byId = new Map(rows.map((r) => [r.id, r]));
  const groups = clusterStories(rows as unknown as (Candidate & { id: string })[]).map((g) => g.candidateIds.map((id) => byId.get(id)!));
  const grouped = new Set(groups.flat());
  const stories = [...groups, ...rows.filter((r) => !grouped.has(r)).map((r) => [r])];
  const usable = articles.filter((a) => !a.lang && !isExcluded(a.title));
  if (stories.length === 0 || usable.length === 0) return { stories: 0, rows: [] };

  const matcher = new CoverageMatcher(stories.map((s, i) => ({ id: String(i), articles: s })), usable.slice(0, 20_000));
  matcher.add(usable);
  const found = matcher.results();

  const grown = stories.flatMap((story, i) => {
    const have = new Set(story.map((r) => r.domain));
    const urls = new Set(story.map((r) => r.url));
    const reports = new Set(story.map((r) => reportKey(r.title)));
    const countries = new Set(story.map((r) => r.source_country).filter(Boolean));
    const fresh = (found.get(String(i)) ?? [])
      .map((a) => ({ a, country: countryForDomain(a.domain) || byDomain.get(a.domain) || null }))
      // A reprint of a report we already have adds nothing to write from.
      .filter(({ a, country }) => country && !have.has(a.domain) && !urls.has(a.url) && !reports.has(reportKey(a.title)) && reports.add(reportKey(a.title)));
    const trusted = fresh.filter((f) => TRUSTED_DOMAINS.has(f.a.domain));
    const others = fresh.filter((f) => !TRUSTED_DOMAINS.has(f.a.domain));
    const newCountry = others.filter((f) => !countries.has(f.country) && countries.add(f.country));
    const add = [...new Set([...trusted, ...newCountry, ...others])].slice(0, Math.max(0, FULL - have.size));
    const total = have.size + add.length;
    return add.length && total >= MIN_AFTER ? [{ add, total, ours: topicOf(story.map((r) => ({ title: r.title, domain: r.domain }))) !== "Other" }] : [];
  });
  // Subjects we cover first, then the stories with the most outlets.
  const best = grown.sort((a, b) => Number(b.ours) - Number(a.ours) || b.total - a.total).slice(0, maxStories);
  return { stories: best.length, rows: best.flatMap((g) => g.add.map((f) => toCandidate(f.a, f.country))) };
}
