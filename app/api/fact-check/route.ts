import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { sendAlert } from "@/lib/alerts";
import { researchStory } from "@/lib/research";
import { checkFacts, factScore, quoteSources, type SourceText } from "@/lib/factCheck";

export const maxDuration = 300;

type Cand = { id: string; url: string; title: string | null; domain: string; summary: string | null };

// Checks one draft against the articles it was written from, then releases it
// to the review queue. A draft that could not be checked gets no score at all:
// it is released as "Not checked", never with a made-up number.
export async function POST(req: NextRequest) {
  // Only our own pipeline calls this; it shares the cron secret.
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { slug, quotes } = await req.json();
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });

  // story_drafts has no `id` column: slug is its identifier everywhere.
  const supabase = supabaseServer();
  const { data: draft, error } = await supabase.from("story_drafts").select("slug, headline, dek, body, articles").eq("slug", slug).single();
  if (error || !draft) return NextResponse.json({ error: "Draft not found" }, { status: 404 });

  await supabase.from("story_drafts").update({ fact_check_status: "checking" }).eq("slug", slug);

  try {
    const ids = ((draft.articles ?? []) as { candidate_id: string }[]).map((a) => a.candidate_id);
    const { data: rows } = await supabase.from("story_candidates").select("id, url, title, domain, summary").in("id", ids);
    const byId = new Map(((rows ?? []) as Cand[]).map((c) => [c.id, c]));
    const cands = ids.map((id) => byId.get(id)).filter((c): c is Cand => !!c);

    const research = await researchStory(cands.map((c) => ({ title: c.title ?? "", domain: c.domain, url: c.url })), [], { maxText: 6000, maxArticles: 6 });
    const read = [...new Set(research.notes.map((n) => n.domain))];
    const sources: SourceText[] = [
      ...research.notes.map((n) => ({ domain: n.domain, text: `${n.title}\n${n.text}` })),
      // Outlets we may not read still count through their headline and feed summary.
      ...cands.filter((c) => !read.includes(c.domain) && c.summary).map((c) => ({ domain: c.domain, text: `${c.title ?? ""}\n${c.summary}` })),
      // What the writer found in its own searches.
      ...quoteSources(quotes),
    ];

    if (sources.length === 0) {
      await supabase
        .from("story_drafts")
        .update({ fact_check_status: "done", fact_check_flags: null, quality_score: null, workflow_status: "in_review" })
        .eq("slug", slug);
      return NextResponse.json({ success: true, quality_score: null, note: "No source text to check against" });
    }

    const result = await checkFacts({ headline: draft.headline, dek: draft.dek ?? "", body: draft.body ?? "" }, sources, read, AbortSignal.timeout(240_000));
    const score = factScore(result);
    await supabase
      .from("story_drafts")
      .update({ fact_check_status: result.error ? "failed" : "done", fact_check_flags: result, quality_score: score, workflow_status: "in_review" })
      .eq("slug", slug);
    if (result.error) await sendAlert("fact-check", `Draft ${draft.slug}: ${result.error}`);
    return NextResponse.json({ success: !result.error, quality_score: score, claims: result.claims });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    // It still has to reach the review queue, marked as failed, rather than
    // stay at "checking" for good.
    await supabase
      .from("story_drafts")
      .update({ fact_check_status: "failed", quality_score: null, workflow_status: "in_review" })
      .eq("slug", slug);
    await sendAlert("fact-check", `Draft ${draft.slug}: ${message}`);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
