import type { StoryCoverage } from "./coverageSummary";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { supabase } from "./supabase";
import { articleHost, resolveSourceCountry } from "./outletCountries";

export type ConfidenceLevel = "direct" | "likely" | "possible";

export type ImpactNode = {
  confidence: ConfidenceLevel;
  audience: string;
  mechanism: string;
};

export type ArticleRole = "primary" | "local" | "international" | "source";

export type Source = {
  url: string;
  title: string;
  domain: string;
  sourceCountry: string | null;
  role: ArticleRole;
};

export type Story = {
  slug: string;
  category: string;
  status?: "developing" | "settled";
  headline: string;
  dek: string;
  body: string;
  readTime: string;
  hasVideo?: boolean;
  impactNodes?: ImpactNode[]; // empty/null = plain brief
  sources?: Source[];
  chanakyaAnalysis?: string;
  offLens?: string;
  offLensCountries?: Record<string, number>;
  localCheck?: Record<string, number>; // per subject country: its outlets that ran something like this; 0 = none found
  coverage?: StoryCoverage; // story page only: too big for the list
  subjectCountries?: string[];
  imageUrl?: string;
  publishedAt: string; // ISO timestamp from stories.created_at
  qualityScore?: number | null;
};

// Supabase rows use snake_case; map to the camelCase Story type used across the UI
type StoryRow = {
  slug: string;
  category: string;
  status: "developing" | "settled" | null;
  headline: string;
  dek: string;
  body: string;
  read_time: string;
  has_video: boolean | null;
  impact_nodes: ImpactNode[] | null;
  sources: { url: string; title: string; domain: string; source_country: string | null; role: ArticleRole }[] | null;
  chanakya_analysis: string | null;
  off_lens: string | null;
  off_lens_countries: Record<string, number> | null;
  coverage?: StoryCoverage | null;
  checked?: Record<string, number> | null; // coverage->checked, read alone for lists
  subject_countries: string[] | null;
  image_url: string | null;
  created_at: string;
  quality_score: number | null;
};

function mapRow(row: StoryRow): Story {
  return {
    slug: row.slug,
    category: row.category,
    status: row.status ?? undefined,
    headline: row.headline,
    dek: row.dek,
    body: row.body,
    readTime: row.read_time,
    hasVideo: row.has_video ?? false,
    impactNodes: row.impact_nodes && row.impact_nodes.length > 0 ? row.impact_nodes : undefined,
    sources: row.sources && row.sources.length > 0
      ? row.sources.map((s) => ({ url: s.url, title: s.title, domain: articleHost(s.url) || s.domain, sourceCountry: resolveSourceCountry(s.source_country, s.domain, s.url), role: s.role }))
      : undefined,
    chanakyaAnalysis: row.chanakya_analysis ?? undefined,
    offLens: row.off_lens ?? undefined,
    offLensCountries: row.off_lens_countries ?? undefined,
    ...(row.checked ?? row.coverage?.checked ? { localCheck: (row.checked ?? row.coverage?.checked)! } : {}),
    ...(row.coverage?.items?.length ? { coverage: row.coverage } : {}),
    subjectCountries: row.subject_countries && row.subject_countries.length > 0 ? row.subject_countries : undefined,
    imageUrl: row.image_url ?? undefined,
    publishedAt: row.created_at,
    qualityScore: row.quality_score,
  };
}

// Everything the list views (home, today, lens, regions, sitemap, feed) need,
// without `body` -- the article text is the largest column and only the story
// page reads it (via getStoryBySlug). Pulling it into every list render was a
// major source of database egress.
const LIST_COLUMNS =
  "slug, category, status, headline, dek, read_time, has_video, impact_nodes, sources, chanakya_analysis, off_lens, off_lens_countries, checked:coverage->checked, subject_countries, image_url, created_at, quality_score";

// List views only read each source's outlet and country (coverage counts, the
// regions map), never its url or title, so keep just those. Smaller is not
// cosmetic: Next's data cache refuses anything over 2 MB, and the full list was
// over that, which silently turned the cache off.
const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

// Cards show a clamped Chanakya's Move line, an Off-Lens preview of a few lines,
// and the mechanism only as a hover tooltip; the story page reads the full text.
export function toListStory(story: Story): Story {
  return {
    ...story,
    chanakyaAnalysis: story.chanakyaAnalysis ? clip(story.chanakyaAnalysis, 220) : story.chanakyaAnalysis,
    offLens: story.offLens ? clip(story.offLens, 600) : story.offLens,
    impactNodes: story.impactNodes?.map((n) => ({ ...n, mechanism: clip(n.mechanism ?? "", 160) })),
    sources: story.sources?.map((x) => ({ url: "", title: "", domain: x.domain, sourceCountry: x.sourceCountry, role: x.role })),
  };
}

// Next's data cache refuses anything over 2 MB and fails silently, which would send
// every page render back to the database for the whole table. Keep the list safely
// under that as the archive grows: first shorter previews, then no tooltip text,
// and only then fewer of the oldest stories (the sitemap has its own light list).
export const LIST_CACHE_BUDGET = 1_800_000;

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

export function fitToBytes(stories: Story[], max = LIST_CACHE_BUDGET): Story[] {
  if (bytes(stories) <= max) return stories;
  const shorter = stories.map((s) => ({
    ...s,
    chanakyaAnalysis: s.chanakyaAnalysis ? clip(s.chanakyaAnalysis, 140) : s.chanakyaAnalysis,
    offLens: s.offLens ? clip(s.offLens, 240) : s.offLens,
    impactNodes: s.impactNodes?.map((n) => ({ ...n, mechanism: "" })),
  }));
  if (bytes(shorter) <= max) return shorter;
  const newestFirst = [...shorter].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  let keep = newestFirst.length;
  while (keep > 150 && bytes(newestFirst.slice(0, keep)) > max) keep = Math.max(150, Math.floor(keep * 0.9));
  const kept = new Set(newestFirst.slice(0, keep).map((s) => s.slug));
  return shorter.filter((s) => kept.has(s.slug));
}

async function fetchAllStories(): Promise<Story[]> {
  // Newest first. The fact-check score is for the reviewer, never for ranking:
  // one high score would otherwise sit above every newer story for good.
  const read = (columns: string) => supabase.from("stories").select(columns).order("created_at", { ascending: false });
  let { data, error } = await read(LIST_COLUMNS);
  // The coverage check is an extra: without it stories still show, just with no "none found" lines.
  if (error) ({ data, error } = await read(LIST_COLUMNS.replace(" checked:coverage->checked,", "")));
  if (error) {
    // Throw, so a failed read is never stored in the cache as "no stories".
    throw new Error(`Failed to fetch stories: ${error.message}`);
  }
  const list = (data as unknown as Omit<StoryRow, "body">[]).map((row) => toListStory(mapRow({ ...row, body: "" })));
  const fitted = fitToBytes(list);
  if (fitted.length < list.length) console.warn(`Story list trimmed to fit the 2 MB cache: kept ${fitted.length} of ${list.length} stories.`);
  return fitted;
}

// Every story's address and date, for the sitemap: tiny, so it never has to drop old stories.
async function fetchSitemapEntries(): Promise<{ slug: string; publishedAt: string }[]> {
  const { data, error } = await supabase.from("stories").select("slug, created_at").order("created_at", { ascending: false });
  if (error) throw new Error(`Failed to fetch sitemap entries: ${error.message}`);
  return (data as { slug: string; created_at: string }[]).map((r) => ({ slug: r.slug, publishedAt: r.created_at }));
}

const cachedSitemapEntries = unstable_cache(fetchSitemapEntries, ["sitemap-entries"], { revalidate: 43200, tags: ["stories"] });

export async function getSitemapEntries(): Promise<{ slug: string; publishedAt: string }[]> {
  try {
    return await cachedSitemapEntries();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return [];
  }
}

// Shared read across instances and builds, refreshed every 12 hours or when a
// story is published, edited, unpublished or backfilled (updateTag / revalidateTag("stories")).
const cachedStories = unstable_cache(fetchAllStories, ["all-stories"], { revalidate: 43200, tags: ["stories"] });

// Second layer, in this process: one read serves every page rendered by the same
// server instance or build worker for five minutes. This is what stops a deploy
// (dozens of prerendered pages) or an hour of page regenerations from each
// downloading the whole table, even if the shared cache is full or cold.
const MEMO_MS = 5 * 60 * 1000;
let memo: { at: number; stories: Promise<Story[]> } | null = null;

export function resetStoriesMemo() {
  memo = null;
}

export async function getAllStories(): Promise<Story[]> {
  if (memo && Date.now() - memo.at < MEMO_MS) return memo.stories;
  const stories = cachedStories();
  memo = { at: Date.now(), stories };
  try {
    return await stories;
  } catch (e) {
    memo = null; // never remember a failure
    console.error(e instanceof Error ? e.message : e);
    return [];
  }
}

// Wrapped in React's per-request cache: a story page and its metadata both ask
// for the same story during one render, and this makes that a single read.
export const getStoryBySlug = cache(async (slug: string): Promise<Story | null> => {
  const { data, error } = await supabase
    .from("stories")
    .select("*")
    .eq("slug", slug)
    .single();
  if (error || !data) return null;
  return mapRow(data as StoryRow);
});

// The share-image route draws only a headline and a category, so it reads just
// those two columns instead of the whole story row (body, analysis, sources).
export async function getStoryForOg(slug: string): Promise<{ headline: string; category: string | null } | null> {
  const { data, error } = await supabase
    .from("stories")
    .select("headline, category")
    .eq("slug", slug)
    .single();
  if (error || !data) return null;
  return { headline: (data as { headline: string }).headline, category: (data as { category: string | null }).category };
}

// Every story published in one calendar month (period "YYYY-MM", UTC), for the Lens
// Monthly charts. Server only; the body is left out.
export async function getStoriesForMonth(period: string): Promise<Story[]> {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) return [];
  const start = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  const end = new Date(Date.UTC(Number(m[1]), Number(m[2]), 1));
  const { supabaseServer } = await import("./supabase-server");
  const { data, error } = await supabaseServer()
    .from("stories")
    .select(LIST_COLUMNS)
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString())
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error || !data) return [];
  return (data as unknown as StoryRow[]).map((r) => mapRow({ ...r, body: "" } as StoryRow));
}
