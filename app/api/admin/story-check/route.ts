import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { isOwnerEmail } from "@/lib/memberAccess";
import { supabaseServer } from "@/lib/supabase-server";
import { judgeHeadlines, verdictKey } from "@/lib/sameStory";

// Owner only. Runs the "same story?" check on the sources of the latest stories,
// plus two groups with planted wrong articles, and prints what it would remove.
// Saves and changes nothing. Costs well under a cent.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Real headlines from 30 December 2026; "wrong" ones were matched by shared words.
export const KNOWN = [
  {
    headline: "Germany building collapse: seven killed; police suspect deliberate explosion",
    right: ["Resident investigated after eight killed in German building collapse", "Police suspect deadly apartment block collapse triggered by resident trying to take own life", "Deliberate blast suspected after deadly building collapse", "Death toll from Leverkusen apartment building collapse rises to eight"],
    wrong: ["Death toll from Sheikhupura roof collapse rises to 6", "Death toll in Ukrainian attack on Lgov rises to 18", "Pakistan: Five killed, 14 others injured in roof collapse in Lahore", "Roof collapse kills five in Sheikhupura"],
  },
  {
    headline: "UAE orders trial of flydubai co-pilot on hijacking, attempted murder charges",
    right: ["Omani co-pilot accused of flydubai hijacking to stand trial on terrorism charges", "UAE to try Flydubai co-pilot for terrorism"],
    wrong: ["Ukrainian pilot among four killed in plane crash near Nigerian airport"],
  },
];

export async function GET() {
  const user = await getSessionUser();
  if (!user || !isOwnerEmail(user.email)) return new NextResponse("Not found", { status: 404 });
  const lines = ["Same-story check (owner only; nothing is saved)", ""];
  const signal = AbortSignal.timeout(50_000);

  let ok = 0;
  let total = 0;
  for (const g of KNOWN) {
    const { verdicts, error } = await judgeHeadlines({ headline: g.headline }, [...g.right, ...g.wrong], {}, signal);
    if (error) lines.push(`DID NOT RUN: ${error}`);
    for (const [titles, want] of [[g.right, 1], [g.wrong, 0]] as const) {
      for (const t of titles) {
        total++;
        if (verdicts[verdictKey(t)] === want) ok++;
        else lines.push(`MISTAKE: should be ${want ? "kept" : "removed"}: ${t}`);
      }
    }
  }
  lines.push(`Known examples: ${ok} of ${total} right`, "", "Latest stories:");

  const { data, error } = await supabaseServer().from("stories").select("slug, headline, dek, sources").order("created_at", { ascending: false }).limit(12);
  if (error) lines.push(`Could not read stories: ${error.message}`);
  const stories = (data ?? []) as { slug: string; headline: string; dek: string | null; sources: { title: string; domain: string }[] | null }[];
  const reports = await Promise.all(
    stories.map(async (s) => {
      const sources = (s.sources ?? []).filter((x) => x.title);
      const r = await judgeHeadlines({ headline: s.headline, summary: s.dek }, sources.map((x) => x.title), {}, signal);
      const wrong = sources.filter((x) => r.verdicts[verdictKey(x.title)] === 0);
      return [`- ${s.headline}`, r.error ? `    did not run: ${r.error}` : `    ${sources.length} sources, ${wrong.length} look wrong`, ...wrong.map((w) => `    x ${w.domain}: ${w.title}`)];
    }),
  );
  lines.push(...reports.flat());
  return new NextResponse(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
