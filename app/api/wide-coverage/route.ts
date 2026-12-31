import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { sendAlert } from "@/lib/alerts";
import { findCoverage, loadCountries } from "@/lib/wideCoverage";
import { summarise, type StoryCoverage } from "@/lib/coverageSummary";
import { translateStory, type Terms } from "@/lib/foreignTerms";
import { judgeHeadlines, verdictKey } from "@/lib/sameStory";
import { refreshAfterStoryUpdates } from "@/lib/siteRefresh";

export const maxDuration = 300;

const HOURS = 36;
const MIN_OUTLETS = 3;

type Row = { slug: string; headline: string; dek: string | null; sources: { title: string }[] | null; coverage?: StoryCoverage | null };

// Every two hours: finds all the outlets that ran each recent story and puts
// them on its page. A headline is shown only once a small model has confirmed it
// is the same story; each headline is judged once, then remembered. Needs supabase/wide-coverage.sql.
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
  // The words to look for in other languages: asked once per story, then kept.
  const terms = new Map<string, Terms>();
  let checkError: string | undefined;
  for (let i = 0; i < stories.length; i += 10) {
    await Promise.all(
      stories.slice(i, i + 10).map(async (s) => {
        try {
          terms.set(s.slug, s.coverage?.terms ?? (await translateStory({ headline: s.headline, summary: s.dek }, AbortSignal.timeout(20_000))));
        } catch (e) {
          checkError ??= e instanceof Error ? e.message : "Unknown error"; // tried again next run
        }
      }),
    );
  }
  const targets = stories.map((s) => ({ id: s.slug, articles: [{ title: s.headline, summary: s.dek }, ...(s.sources ?? []).map((x) => ({ title: x.title }))], terms: terms.get(s.slug) }));
  const [{ found, files, articles }, byDomain] = await Promise.all([findCoverage(targets, HOURS, signal), loadCountries(signal)]);
  if (articles === 0) {
    await sendAlert("wide-coverage", "GDELT's article files could not be read, so no coverage was added.");
    return NextResponse.json({ error: "no article files", files }, { status: 502 });
  }

  const changed: string[] = [];
  const failed: string[] = [];
  const at = new Date().toISOString();
  let judged = 0;
  const update = async (s: Row) => {
    const all = found.get(s.slug) ?? [];
    const before = s.coverage ?? null;
    const words = terms.get(s.slug);
    const newWords = !!words && !before?.terms;
    if (all.length < MIN_OUTLETS && !newWords) return;
    const r = await judgeHeadlines({ headline: s.headline, summary: s.dek }, all.length < MIN_OUTLETS ? [] : all.map((f) => f.title), before?.verdicts ?? {}, signal);
    judged += r.judged;
    checkError ??= r.error;
    const list = all.filter((f) => r.verdicts[verdictKey(f.title)] === 1);
    const verdicts = { ...before?.verdicts, ...r.verdicts };
    // Old reports slide out of the window, so only ever replace with a fuller
    // list, unless the saved one was made before headlines were checked.
    const better = list.length >= MIN_OUTLETS && (list.length > (before?.outlets ?? 0) || !before?.verdicts);
    let row: Record<string, unknown>;
    if (better) {
      const coverage = { ...summarise(list, byDomain, at), verdicts, ...(words ? { terms: words } : {}) };
      row = { coverage, off_lens_countries: coverage.countries };
    } else if (r.judged > 0 || newWords) {
      // Nothing better to show, but remember what was asked and judged.
      const kept = before?.verdicts ? before : { outlets: 0, reports: 0, countries: {}, items: [], at };
      row = { coverage: { ...kept, verdicts, ...(words ? { terms: words } : {}) } };
      // A list from before the check that failed it must not stay on the map.
      if (before && !before.verdicts) row.off_lens_countries = {};
    } else return;
    const { error: e } = await db.from("stories").update(row).eq("slug", s.slug);
    if (e) failed.push(`${s.slug}: ${e.message}`);
    else if (better || (before && !before.verdicts)) changed.push(s.slug);
  };
  for (let i = 0; i < stories.length; i += 8) await Promise.all(stories.slice(i, i + 8).map(update));
  refreshAfterStoryUpdates(changed);
  if (failed.length) await sendAlert("wide-coverage", `Could not save ${failed.length}: ${failed.slice(0, 3).join("; ")}`);
  if (checkError) await sendAlert("wide-coverage", `Some headlines or languages could not be checked, so they were left out: ${checkError}`);
  return NextResponse.json({ stories: stories.length, files, articles, judged, updated: changed.length, failed: failed.length });
}
