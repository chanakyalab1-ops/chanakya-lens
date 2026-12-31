import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { sendAlert } from "@/lib/alerts";
import { loadArticles, loadCountries } from "@/lib/wideCoverage";
import { findMoreSources, toCandidate, type PoolRow } from "@/lib/moreSources";
import { findMissedStories } from "@/lib/missedStories";

export const maxDuration = 180;

const HOURS = 12;
const POOL_HOURS = 48;
const MAX_STORIES = 50;
const MAX_MISSED = 5;

// Every four hours, after the feeds: adds more outlets to the stories already
// waiting, and the odd big story the feeds do not have. Free, and only fills the
// list at /review/proposals: nothing is written until a person approves it.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = supabaseServer();
  const since = new Date(Date.now() - POOL_HOURS * 36e5).toISOString();
  const pages = await Promise.all(
    [0, 1, 2, 3, 4].map((n) =>
      db.from("story_candidates").select("id, url, title, summary, domain, source_country, seen_date, status").gte("seen_date", since).order("seen_date", { ascending: false }).order("id").range(n * 1000, n * 1000 + 999),
    ),
  );
  const failed = pages.find((p) => p.error)?.error;
  if (failed) {
    await sendAlert("more-sources", `Could not read the articles: ${failed.message}`);
    return NextResponse.json({ error: failed.message }, { status: 500 });
  }
  const all = pages.flatMap((p) => (p.data ?? []) as (PoolRow & { status: string })[]);
  if (all.length === 0) return NextResponse.json({ pool: 0 });

  const signal = AbortSignal.timeout(90_000);
  const [articles, byDomain] = await Promise.all([loadArticles(HOURS, signal), loadCountries(signal)]);
  if (articles.length === 0 || byDomain.size === 0) {
    await sendAlert("more-sources", "GDELT's files could not be read, so no outlets were added.");
    return NextResponse.json({ error: "no article files" }, { status: 502 });
  }

  const more = findMoreSources(all.filter((r) => r.status === "pending"), articles, byDomain, MAX_STORIES);
  const missed = findMissedStories(articles, all, byDomain, MAX_MISSED);
  const rows = [...new Map([...more.rows, ...missed.flatMap((m) => m.articles.map((a) => toCandidate(a, a.country)))].map((r) => [r.url, r])).values()];
  if (rows.length) {
    const { error } = await db.from("story_candidates").upsert(rows, { onConflict: "url", ignoreDuplicates: true });
    if (error) {
      await sendAlert("more-sources", `Could not save the outlets: ${error.message}`);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }
  return NextResponse.json({ pool: all.length, articles: articles.length, stories: more.stories, added: rows.length, missed: missed.map((m) => m.headline) });
}
