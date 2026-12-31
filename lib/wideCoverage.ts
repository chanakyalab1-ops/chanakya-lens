// Finds every outlet that ran a story, using GDELT's free article lists: plain
// files of what news sites worldwide published, about 5,000 English articles an
// hour. (GDELT's search service is separate, rate limited, and often down.)
import { gunzipSync } from "node:zlib";
import { ForeignMatcher, isForeign, type Terms } from "./foreignTerms";
import { stripTokens, type Vec } from "./storyClusters";

const FILES = "https://storage.googleapis.com/data.gdeltproject.org/gdeltv3/gal";
const COUNTRIES = "https://storage.googleapis.com/data.gdeltproject.org/blog/2018-news-outlets-by-country-may2018-update/MASTER-GDELTDOMAINSBYCOUNTRY-MAY2018.TXT";
// GDELT writes its files in these minutes of each hour.
const MINUTES = [1, 2, 16, 17, 31, 32, 46, 47];
// Set by hand-checking matches on a real day: below this, similar but different
// events (another crash, another collapse) start to slip in.
const MIN_MATCH = 0.42;
const MIN_TITLE_WORDS = 2;

export type WideArticle = { title: string; url: string; domain: string; summary: string; at?: string; lang?: string };
export type Target = { id: string; articles: { title: string; summary?: string | null }[]; terms?: Terms };
export type Found = WideArticle & { match: number };

export function fileUrls(hours: number, now = Date.now()): string[] {
  const out: string[] = [];
  const start = new Date(now);
  start.setUTCMinutes(0, 0, 0);
  for (let h = 0; h <= hours; h++) {
    for (const m of MINUTES) {
      const t = start.getTime() - h * 36e5 + m * 6e4;
      if (t > now || t < now - hours * 36e5) continue;
      out.push(`${FILES}/${new Date(t).toISOString().replace(/\D/g, "").slice(0, 12)}00.gal.json.gz`);
    }
  }
  return out;
}

// English articles, and with `foreign` those in the languages we search too.
export function parseArticleList(gz: Uint8Array, foreign = false): WideArticle[] {
  const out: WideArticle[] = [];
  for (const line of gunzipSync(gz).toString("utf8").split("\n")) {
    // Cheap test first: most lines are in languages we skip.
    const lang = line.match(/"lang": "([\w-]+)"/)?.[1];
    if (lang !== "en" && !(foreign && isForeign(lang))) continue;
    try {
      const x = JSON.parse(line) as { title?: string; url?: string; domain?: string; desc?: string; date?: string };
      if (!x.title || !x.url || !x.domain || !/^https?:\/\//.test(x.url)) continue;
      // One company's network of hundreds of made-up city papers, all the same copy.
      if (/\/news\/2\d{8}\//.test(x.url)) continue;
      out.push({ title: x.title, url: x.url, domain: x.domain.replace(/^www\./, "").toLowerCase(), summary: (x.desc ?? "").slice(0, 300), ...(x.date ? { at: x.date } : {}), ...(lang === "en" ? {} : { lang }) });
    } catch {
      // a cut-off line; skip it
    }
  }
  return out;
}

export function vector(title: string, summary: string | null | undefined, idf: (w: string) => number): Vec {
  const v: Vec = new Map();
  for (const w of stripTokens((summary ?? "").slice(0, 300))) v.set(w, 1);
  for (const w of stripTokens(title)) v.set(w, 2);
  let sum = 0;
  for (const [w, n] of v) {
    const x = n * idf(w);
    v.set(w, x);
    sum += x * x;
  }
  const len = Math.sqrt(sum) || 1;
  for (const [w, x] of v) v.set(w, x / len);
  return v;
}

// Matches a stream of articles to stories. An article joins the one story it is
// closest to, and only if it is close to that story's own source articles.
export class CoverageMatcher {
  private idf: (w: string) => number;
  private index = new Map<string, { t: number; a: number; x: number }[]>();
  private found: Map<string, Found>[];
  private titles: Set<string>[][];
  constructor(private targets: Target[], sample: WideArticle[]) {
    const df = new Map<string, number>();
    const docs = [...sample.map((s) => [s.title, s.summary]), ...targets.flatMap((t) => t.articles.map((a) => [a.title, a.summary ?? ""]))];
    for (const [title, summary] of docs) for (const w of new Set([...stripTokens(title), ...stripTokens(summary)])) df.set(w, (df.get(w) ?? 0) + 1);
    this.idf = (w) => Math.log((docs.length + 1) / (df.get(w) ?? 1));
    this.found = targets.map(() => new Map());
    this.titles = targets.map((t) => t.articles.slice(0, 5).map((a) => new Set(stripTokens(a.title))));
    targets.forEach((t, ti) =>
      t.articles.slice(0, 5).forEach((art, a) => {
        for (const [w, x] of vector(art.title, art.summary, this.idf)) this.index.set(w, [...(this.index.get(w) ?? []), { t: ti, a, x }]);
      }),
    );
  }
  add(articles: WideArticle[]) {
    for (const art of articles) {
      const words = stripTokens(art.title);
      if (words.length < 3) continue;
      const sims = new Map<number, number>();
      for (const [w, x] of vector(art.title, art.summary, this.idf)) {
        for (const o of this.index.get(w) ?? []) sims.set(o.t * 8 + o.a, (sims.get(o.t * 8 + o.a) ?? 0) + x * o.x);
      }
      let best = { t: -1, sim: 0 };
      for (const [k, sim] of sims) {
        if (sim < MIN_MATCH || sim <= best.sim) continue;
        // The headlines themselves must overlap, not only the descriptions.
        const title = this.titles[k >> 3][k & 7];
        if (words.filter((w) => title.has(w)).length >= MIN_TITLE_WORDS) best = { t: k >> 3, sim };
      }
      if (best.t < 0) continue;
      const map = this.found[best.t];
      const old = map.get(art.domain);
      if (!old || old.match < best.sim) map.set(art.domain, { ...art, match: Math.round(best.sim * 100) / 100 });
    }
  }
  // One article per outlet, closest first.
  results(): Map<string, Found[]> {
    return new Map(this.targets.map((t, i) => [t.id, [...this.found[i].values()].sort((a, b) => b.match - a.match)]));
  }
}

async function getFile(url: string, signal: AbortSignal): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal, cache: "no-store" });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

// Every English article of the last hours, for work that needs them all at once.
export async function loadArticles(hours: number, signal: AbortSignal): Promise<WideArticle[]> {
  const urls = fileUrls(hours);
  const out: WideArticle[] = [];
  for (let i = 0; i < urls.length && !signal.aborted; i += 12) {
    for (const b of await Promise.all(urls.slice(i, i + 12).map((u) => getFile(u, signal)))) {
      try {
        if (b) out.push(...parseArticleList(b));
      } catch {
        // a damaged file; the others still count
      }
    }
  }
  return out;
}

export async function findCoverage(targets: Target[], hours: number, signal: AbortSignal, also?: (articles: WideArticle[]) => void): Promise<{ found: Map<string, Found[]>; files: number; articles: number }> {
  const urls = fileUrls(hours);
  let matcher: CoverageMatcher | null = null;
  const foreign = new ForeignMatcher(targets);
  let files = 0;
  let articles = 0;
  for (let i = 0; i < urls.length && !signal.aborted; i += 12) {
    const batch = (await Promise.all(urls.slice(i, i + 12).map((u) => getFile(u, signal)))).filter((b): b is Uint8Array => !!b);
    const lists = batch.map((b) => {
      try {
        return parseArticleList(b, true);
      } catch {
        return [];
      }
    });
    matcher ??= lists.some((l) => l.length) ? new CoverageMatcher(targets, lists.flat().filter((a) => !a.lang)) : null;
    also?.(lists.flat());
    for (const l of lists) {
      files++;
      articles += l.length;
      matcher?.add(l.filter((a) => !a.lang));
      foreign.add(l.filter((a) => a.lang));
    }
  }
  // English first: those are the ones most readers can open and read.
  const english = matcher?.results() ?? new Map<string, Found[]>();
  const others = foreign.results();
  const found = new Map(targets.map((t) => [t.id, [...(english.get(t.id) ?? []), ...(others.get(t.id) ?? [])]]));
  return { found, files, articles };
}

export function parseCountries(txt: string): Map<string, string> {
  return new Map(txt.split("\n").map((l) => l.trim().split("\t")).filter((p) => p.length >= 3).map((p) => [p[0], p[2]] as const));
}

export async function loadCountries(signal: AbortSignal): Promise<Map<string, string>> {
  const b = await getFile(COUNTRIES, signal);
  return b ? parseCountries(new TextDecoder().decode(b)) : new Map();
}
