import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { isOwnerEmail } from "@/lib/memberAccess";
import { supabaseServer } from "@/lib/supabase-server";
import { geminiKey } from "@/lib/geminiKey";
import { fetchGdeltCoverage } from "@/lib/gdelt";
import { buildSystemPrompt, buildUserPrompt, tryParseJson, cleanParsedDraft, requestDraft, researchSetup, type DraftUsage, type GeneratedDraft, type StoryFormat } from "@/lib/anthropic-server";
import { researchStory, type Research } from "@/lib/research";
import { loadPastStories } from "@/lib/pastStories";
import { haikuCost } from "@/lib/draftCost";
import { checkFacts, factScore, type FactCheck } from "@/lib/factCheck";
import { checkDraft, type DraftReport } from "@/lib/draftCheck";

// Owner-only test: re-draft some recent stories another way, from the same source
// articles the live pipeline used, and show both drafts side by side.
// Read-only: nothing is saved or published.
//   ?engine=haiku&searches=3&n=3   research first, then Haiku 5.5 (costs a few cents a story)
//   add &format=brief to test short briefs
//   ?engine=gemini&n=3             Gemini, using the key already on the site
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Row = {
  slug: string; category: string | null; status: string | null; headline: string; dek: string | null; body: string;
  impact_nodes: GeneratedDraft["impactNodes"] | null; chanakya_analysis: string | null; off_lens: string | null;
  subject_countries: string[] | null; articles: { candidate_id: string }[] | null;
};
type Cand = { id: string; url: string; title: string | null; source_country: string | null; domain: string; summary: string | null };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function rowToDraft(r: Row): GeneratedDraft {
  return {
    headline: r.headline, dek: r.dek ?? "", body: r.body, category: r.category ?? "", readTime: "", statusTag: (r.status as GeneratedDraft["statusTag"]) ?? null,
    impactNodes: r.impact_nodes ?? [], chanakyaAnalysis: r.chanakya_analysis, offLens: r.off_lens, subjectCountries: r.subject_countries ?? [],
  } as GeneratedDraft;
}

async function geminiDraft(model: string, key: string, system: string, user: string, grounded: boolean): Promise<Attempt> {
  const t0 = Date.now();
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: AbortSignal.timeout(100_000),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 8000 },
        ...(grounded ? { tools: [{ googleSearch: {} }] } : {}),
      }),
    });
    const secs = Math.round((Date.now() - t0) / 100) / 10;
    if (!res.ok) return { draft: null, error: `HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`, secs };
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (!text) return { draft: null, error: "empty answer", secs };
    return { draft: cleanParsedDraft(tryParseJson(text)), secs };
  } catch (e) {
    return { draft: null, error: e instanceof Error ? e.message.slice(0, 200) : "failed", secs: Math.round((Date.now() - t0) / 100) / 10 };
  }
}

type Attempt = { draft: GeneratedDraft | null; error?: string; secs: number; usage?: DraftUsage; research?: Research; facts?: FactCheck; factsError?: string };

async function haikuDraft(
  arts: Parameters<typeof requestDraft>[0],
  gdelt: Parameters<typeof requestDraft>[1],
  setup: Parameters<typeof requestDraft>[2],
  past: Parameters<typeof researchStory>[1],
  format: StoryFormat,
): Promise<Attempt> {
  const t0 = Date.now();
  const secs = () => Math.round((Date.now() - t0) / 100) / 10;
  const research = await researchStory(arts, past);
  try {
    const { draft, usage } = await requestDraft(arts, gdelt, setup, research, AbortSignal.timeout(120_000), format);
    const done: Attempt = { draft, usage, research, secs: secs() };
    const sources = [
      ...research.notes.map((n) => ({ domain: n.domain, text: `${n.title}\n${n.text}` })),
      ...arts.filter((a) => a.summary && !research.notes.some((n) => n.domain === a.domain)).map((a) => ({ domain: a.domain, text: `${a.title}\n${a.summary}` })),
    ];
    if (sources.length === 0) return { ...done, factsError: "no source text" };
    try {
      return { ...done, facts: await checkFacts(draft, sources, research.notes.map((n) => n.domain), AbortSignal.timeout(60_000)) };
    } catch (e) {
      return { ...done, factsError: e instanceof Error ? e.message.slice(0, 200) : "failed" };
    }
  } catch (e) {
    return { draft: null, research, error: e instanceof Error ? e.message.slice(0, 200) : "failed", secs: secs() };
  }
}

const cents = (usd: number) => `${(usd * 100).toFixed(1)} cents`;

function researchLine(r: Research): string {
  const read = r.notes.map((n) => `${esc(n.domain)} (${n.text.split(/\s+/).length} words)`).join(", ") || "none";
  const skipped = r.skipped.map((x) => `${esc(x.domain)}: ${esc(x.reason)}`).join("; ") || "none";
  return `<p class="m">Free research. Read: ${read}. Our earlier stories: ${r.past.length}. Could not read: ${skipped}.</p>`;
}

function factLine(a: Attempt): string {
  if (a.factsError) return `<p class="bad">Fact check did not run: ${esc(a.factsError)}</p>`;
  if (!a.facts) return "";
  const f = a.facts;
  const flagged = f.claims.filter((c) => c.status !== "supported").map((c) => `<li>${c.status === "contradicted" ? "Conflicts with a source" : "Not in the articles we read"}: ${esc(c.claim)}${c.evidence ? ` <small>${esc(c.evidence)}</small>` : ""}</li>`).join("");
  return `<p class="m">Fact check: matches sources ${factScore(f)}/100, ${f.claims.filter((c) => c.status === "supported").length} of ${f.claims.length} claims supported.${f.missingNumbers.length ? ` Numbers to check: ${esc(f.missingNumbers.join(", "))}.` : ""}${f.missingQuotes.length ? ` Quotations not found: ${esc(f.missingQuotes.join(" | "))}.` : ""}</p>${flagged ? `<ul>${flagged}</ul>` : ""}`;
}

function card(title: string, d: GeneratedDraft | null, rep: DraftReport, extra = ""): string {
  if (!d) return `<div class="c"><h3>${title}</h3><p class="bad">${esc(extra || "no draft")}</p></div>`;
  const nodes = (d.impactNodes ?? []).map((n) => `<li><b>${esc(n.confidence)}</b> ${esc(n.audience)}: ${esc(n.mechanism)}</li>`).join("");
  return `<div class="c"><h3>${title}${extra ? ` <small>${esc(extra)}</small>` : ""}</h3>
<p class="m">${esc(d.category)} · ${rep.bodyWords} words · ${rep.impactNodes} impact nodes · Move ${rep.hasMove ? "yes" : "no"} · Off-Lens ${rep.hasOffLens ? "yes" : "no"}</p>
${rep.problems.length ? `<p class="bad">Rule problems: ${rep.problems.map(esc).join("; ")}</p>` : `<p class="good">No rule problems</p>`}
<h4>${esc(d.headline)}</h4><p><i>${esc(d.dek ?? "")}</i></p><p>${esc(d.body).replace(/\n+/g, "</p><p>")}</p>
<ul>${nodes}</ul>${d.chanakyaAnalysis ? `<p><b>Move:</b> ${esc(d.chanakyaAnalysis)}</p>` : ""}${d.offLens ? `<p><b>Off-Lens:</b> ${esc(d.offLens)}</p>` : ""}</div>`;
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || !isOwnerEmail(user.email)) return new NextResponse("Not found", { status: 404 });
  const haiku = req.nextUrl.searchParams.get("engine") === "haiku";
  const setup = researchSetup(Number(req.nextUrl.searchParams.get("searches") ?? 3));
  const format: StoryFormat = haiku && req.nextUrl.searchParams.get("format") === "brief" ? "brief" : "full";
  const key = geminiKey() ?? "";
  if (haiku && !process.env.ANTHROPIC_API_KEY) return new NextResponse("No Anthropic key set on this deployment.", { status: 500 });
  if (!haiku && !key) return new NextResponse("No Gemini key set on this deployment.", { status: 500 });

  const n = Math.min(8, Math.max(1, Number(req.nextUrl.searchParams.get("n")) || 3));
  const model = haiku ? setup.model : (req.nextUrl.searchParams.get("model") ?? "gemini-flash-latest").replace(/[^a-z0-9.\-]/gi, "");
  const grounded = req.nextUrl.searchParams.get("search") !== "off";

  const db = supabaseServer();
  const { data: rows, error } = await db
    .from("story_drafts")
    .select("slug, category, status, headline, dek, body, impact_nodes, chanakya_analysis, off_lens, subject_countries, articles")
    .not("articles", "is", null)
    .order("created_at", { ascending: false })
    .limit(n * 3);
  if (error) return new NextResponse(`Could not read drafts: ${error.message}`, { status: 500 });

  const picked = ((rows ?? []) as Row[]).filter((r) => (r.articles ?? []).length > 0 && r.body).slice(0, n);
  const ids = [...new Set(picked.flatMap((r) => (r.articles ?? []).map((a) => a.candidate_id)))];
  const { data: cands } = await db.from("story_candidates").select("id, url, title, source_country, domain, summary").in("id", ids);
  const byId = new Map(((cands ?? []) as Cand[]).map((c) => [c.id, c]));

  const past = haiku ? await loadPastStories(db) : [];
  const label = haiku ? `Haiku 5.5${format === "brief" ? " brief" : ""}, research first, max ${setup.maxSearches} searches` : `Gemini (${model})`;
  const system = buildSystemPrompt().replace(/You have a web_search tool\./g, "You have a web search tool.");
  const enc = new TextEncoder();
  const head = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Model test</title>
<style>body{font:15px/1.5 system-ui;margin:20px;background:#f6f7fb;color:#111a2e}.row{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media(max-width:800px){.row{grid-template-columns:1fr}}
.c{background:#fff;border:1px solid #dfe3ec;padding:12px 14px;border-radius:4px}.m{color:#6b7690;font-size:12px}.bad{color:#c0392b}.good{color:#1f8f56}small{font-weight:400;color:#6b7690}h2{margin:26px 0 8px;font-size:18px}h3{margin:0 0 4px}h4{margin:8px 0 2px}table{border-collapse:collapse;background:#fff}td,th{border:1px solid #dfe3ec;padding:5px 10px;text-align:left}</style>
<h1>Story drafting test</h1>
<p>Read-only. Nothing saved or published. Same source articles as the live draft. Testing: <b>${esc(label)}</b>${haiku ? "" : `, Google search ${grounded ? "on" : "off"}`}.</p>
<p><i>Each story appears below as it finishes (about 30-60 seconds each). Keep this page open. The summary table is at the bottom.</i></p>
<!-- ${" ".repeat(2048)} -->`;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (t: string) => controller.enqueue(enc.encode(t));
      send(head);
      let ok = 0, parsed = 0, clean = 0, totalSecs = 0, cost = 0, searches = 0;
      const haikuReports: DraftReport[] = [], gemReports: DraftReport[] = [];
      try {
        for (let i = 0; i < picked.length; i += 2) {
          const batch = picked.slice(i, i + 2);
          await Promise.all(batch.map(async (r) => {
            const arts = (r.articles ?? []).map((a) => byId.get(a.candidate_id)).filter((c): c is Cand => !!c)
              .map((c) => ({ title: c.title ?? "", domain: c.domain, sourceCountry: c.source_country, url: c.url, summary: c.summary }));
            const hRep = checkDraft(rowToDraft(r));
            if (arts.length === 0) { send(`<h2>${esc(r.headline)}</h2><p class="bad">Source articles are gone, skipped.</p>`); return; }
            const gdelt = await fetchGdeltCoverage(arts[0].title).catch(() => []);
            const g = haiku
              ? await haikuDraft(arts, gdelt, setup, past.filter((p) => p.slug !== r.slug), format)
              : await geminiDraft(model, key, system, buildUserPrompt(arts, gdelt), grounded);
            if (g.usage) { cost += haikuCost(g.usage); searches += g.usage.searches; }
            const gRep = checkDraft(g.draft, format);
            haikuReports.push(hRep); gemReports.push(gRep);
            ok++; totalSecs += g.secs;
            if (g.draft) parsed++;
            if (g.draft && gRep.problems.length === 0) clean++;
            send(`<h2>${esc(r.headline)}</h2><div class="row">${card("Haiku (live)", rowToDraft(r), hRep)}${card(esc(label), g.draft, gRep, g.error ?? `${g.secs}s${g.usage ? `, ${g.usage.searches} searches, ${cents(haikuCost(g.usage))}` : ""}`)}</div>${g.research ? researchLine(g.research) : ""}${factLine(g)}`);
          }));
        }
        const avg = (xs: DraftReport[], f: (r: DraftReport) => number) => (xs.length ? (xs.reduce((a, r) => a + f(r), 0) / xs.length).toFixed(1) : "-");
        send(`<h2>Summary</h2><table><tr><th></th><th>Haiku (live)</th><th>${haiku ? "Haiku 5.5" : "Gemini"}</th></tr>
<tr><td>Drafts that parsed</td><td>${haikuReports.filter((r) => r.ok).length}/${haikuReports.length}</td><td>${parsed}/${ok}</td></tr>
<tr><td>Drafts with zero rule problems</td><td>${haikuReports.filter((r) => r.ok && r.problems.length === 0).length}/${haikuReports.length}</td><td>${clean}/${ok}</td></tr>
<tr><td>Avg body words</td><td>${avg(haikuReports, (r) => r.bodyWords)}</td><td>${avg(gemReports, (r) => r.bodyWords)}</td></tr>
<tr><td>Avg impact nodes</td><td>${avg(haikuReports, (r) => r.impactNodes)}</td><td>${avg(gemReports, (r) => r.impactNodes)}</td></tr>
<tr><td>Avg seconds per draft</td><td>(batch)</td><td>${ok ? (totalSecs / ok).toFixed(1) : "-"}</td></tr>${haiku ? `
<tr><td>Avg searches</td><td>5.4 (Nov bill)</td><td>${ok ? (searches / ok).toFixed(1) : "-"}</td></tr>
<tr><td>Cost per draft</td><td>9.5 cents (Nov bill)</td><td>${ok ? cents(cost / ok) : "-"}</td></tr>
<tr><td>Cost of this test</td><td></td><td>${cents(cost)}</td></tr>` : ""}</table>
<p>The numbers only check format and the prompt's rules. Draft cost leaves out the fact check, which should add about 0.2 cents. Facts and tone need your eyes.</p>`);
      } catch (e) {
        send(`<p class="bad">Stopped: ${esc(e instanceof Error ? e.message : "failed")}</p>`);
      }
      controller.close();
    },
  });
  return new NextResponse(stream, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}
