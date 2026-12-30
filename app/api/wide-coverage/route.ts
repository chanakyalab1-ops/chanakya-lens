import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { sendAlert } from "@/lib/alerts";
import { findCoverage, loadCountries } from "@/lib/wideCoverage";
import { summarise, type StoryCoverage } from "@/lib/coverageSummary";
import { refreshAfterStoryUpdates } from "@/lib/siteRefresh";

export const maxDuration = 300;

const HOURS = 36;
const MIN_OUTLETS = 3;

type Row = { slug: string; headline: string; dek: string | null; sources: { title: string }[] | null; coverage?: StoryCoverage | null };

// Every two hours: finds all the outlets that ran each recent story and puts
// them on its page. Free, and no AI. Needs supabase/wide-coverage.sql.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = supabaseServer();
  const { data, error } = await db
    .from("stories")
    .select("slug, headline, dek, sources, coverage")
    .gte("created_at", new Date(Date.now() - HOURS * 36e5).toISOString())
    .order("created_at", { ascending: false })
    .limit(80);
  if (error) {
    await sendAlert("wide-coverage", `Could not read stories (has supabase/wide-coverage.sql been run?): ${error.message}`);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const stories = (data ?? []) as Row[];
  if (stories.length === 0) return NextResponse.json({ stories: 0 });

  const signal = AbortSignal.timeout(200_000);
  const targets = stories.map((s) => ({ id: s.slug, articles: [{ title: s.headline, summary: s.dek }, ...(s.sources ?? []).map((x) => ({ title: x.title }))] }));
  const [{ found, files, articles }, byDomain] = await Promise.all([findCoverage(targets, HOURS, signal), loadCountries(signal)]);
  if (articles === 0) {
    await sendAlert("wide-coverage", "GDELT's article files could not be read, so no coverage was added.");
    return NextResponse.json({ error: "no article files", files }, { status: 502 });
  }

  const changed: string[] = [];
  const failed: string[] = [];
  const at = new Date().toISOString();
  for (const s of stories) {
    const list = found.get(s.slug) ?? [];
    // Old reports slide out of the window, so only ever replace with a fuller list.
    if (list.length < MIN_OUTLETS || list.length <= (s.coverage?.outlets ?? 0)) continue;
    const coverage = summarise(list, byDomain, at);
    const { error: e } = await db.from("stories").update({ coverage, off_lens_countries: coverage.countries }).eq("slug", s.slug);
    if (e) failed.push(`${s.slug}: ${e.message}`);
    else changed.push(s.slug);
  }
  refreshAfterStoryUpdates(changed);
  if (failed.length) await sendAlert("wide-coverage", `Could not save ${failed.length}: ${failed.slice(0, 3).join("; ")}`);
  return NextResponse.json({ stories: stories.length, files, articles, updated: changed.length, failed: failed.length });
}
