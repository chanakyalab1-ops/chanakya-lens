import { fetchGdeltCoverage, groupByCountry, countByCountry, type GdeltArticle } from "./gdelt";
import { independentReports, NO_RESEARCH, researchBlock, type Research } from "./research";

export type GeneratedImpactNode = {
  audience: string;
  mechanism: string;
  confidence: "direct" | "likely" | "possible";
};

export type GeneratedDraft = {
  headline: string;
  dek: string;
  body: string;
  category: string;
  readTime: string;
  statusTag: "developing" | "settled" | null;
  impactNodes: GeneratedImpactNode[];
  chanakyaAnalysis: string | null;
  offLens: string | null;
  offLensCountries: Record<string, number>;
  subjectCountries: string[];
};

const CATEGORIES = [
  "Trade & Tariffs",
  "Political",
  "Resources",
  "Tech & Regulation",
  "Security & Conflict",
  "Sports & Power",
];

type SourceArticle = { title: string; domain: string; sourceCountry: string | null; url: string; summary?: string | null };

// Research first: the site reads what it can for free (lib/research.ts), then
// the model gets a small, enforced number of paid searches. Off unless
// DRAFT_MODE=research, so switching it on or back is a Vercel setting.
export type DraftSetup = { model: string; maxSearches: number | null };

export const OLD_SETUP: DraftSetup = { model: "claude-haiku-4-5-20251001", maxSearches: null };

export function researchSetup(maxSearches = 3): DraftSetup {
  return { model: "claude-haiku-5-5", maxSearches: Math.min(5, Math.max(1, Math.floor(maxSearches) || 3)) };
}

export function draftSetup(env: Record<string, string | undefined> = process.env): DraftSetup {
  return env.DRAFT_MODE === "research" ? researchSetup(Number(env.DRAFT_MAX_SEARCHES ?? 3)) : OLD_SETUP;
}

const OPEN_RESEARCH = `You have a web_search tool. You are given source article titles, domains, URLs and, where the outlet's feed provided one, a short feed summary, but NOT the full article text. The feed summaries are a starting point, not enough on their own: use web_search to confirm the facts and fill what they leave out. A search or two is usually enough when the summaries already agree on the basics; search more only when they are thin or conflict. Do not draft from the headline alone. Ground every factual claim in what you actually find through search, not what seems plausible.`;

export type StoryFormat = "full" | "brief";

// The more separate reports we already read for free, the fewer paid searches a
// story needs. A full story always keeps at least one, to check the latest state
// of the story. A brief needs none once two separate reports were read.
export function searchesFor(research: Research | null, max: number, format: StoryFormat = "full"): number {
  const reports = independentReports(research?.notes ?? []);
  if (format === "brief") return reports >= 2 ? 0 : 1;
  return Math.min(max, reports >= 3 ? 1 : reports === 2 ? 2 : max);
}

// A brief is three or four sentences of confirmed fact, with no analysis.
export function toBrief(d: GeneratedDraft): GeneratedDraft {
  return { ...d, readTime: "1 min", impactNodes: [], chanakyaAnalysis: null, offLens: null };
}

export function buildBriefPrompt(searches: number): string {
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return `Today's date is ${today}. Donald Trump is the current sitting President of the United States.

You write short news briefs for Chanakya Lens, a geopolitical news platform. A brief tells the reader what happened and what is confirmed. It has no analysis, no forecast and no effect on the reader.

You are given the source articles' titles, outlets and URLs, a short feed summary where there is one, and often <research_notes> with the text of some of the articles.${searches > 0 ? ` You also have a web_search tool with a hard limit of ${searches} ${searches === 1 ? "search" : "searches"}: use it to confirm the central fact.` : ""}

RULES:
- Use only facts that are in the material you were given${searches > 0 ? " or that your search returned" : ""}. Do not add background, numbers, names or dates from memory.
- Attribute any claim that only one side makes to that side. If the reports disagree, say so.
- Never describe the state of a situation ("tensions remain high", "no casualties were reported") unless a report says it.
- body: 3 or 4 sentences, 60 to 100 words, in one paragraph and in your own words. If the material supports only two sentences, write two.
- headline: 60 characters or fewer (hard limit 75), plain news language, main person, place or organisation first. No question, no quotation at the start.
- dek: exactly one sentence of about 90 to 155 characters that adds something the headline does not.
- category must be exactly one of: ${CATEGORIES.join(", ")}
- subjectCountries: the 1 to 3 countries the story is ABOUT, not the outlets' countries, in standard English names.
- No citation markup, links or reference tags anywhere.

Your FINAL message must contain NOTHING except this raw JSON object:

{
  "headline": string,
  "dek": string,
  "body": string,
  "category": string,
  "statusTag": "developing" | "settled" | null,
  "subjectCountries": string[]
}`;
}

function researchProcess(maxSearches: number): string {
  const limit = `${maxSearches} ${maxSearches === 1 ? "search" : "searches"}`;
  return `You are given the source articles' titles, outlets and URLs, a short feed summary where there is one, and often <research_notes> with the text of some of the articles. Start from those notes. You also have a web_search tool with a hard limit of ${limit} for this story, so spend them where they matter most:
- first, the latest state of the story and the central fact, if the notes do not already have it from two independent outlets;
- then a key number, name or date that is missing, or a point where the notes conflict.
Search for specific things, not the headline again. If the notes already cover the story well, use fewer searches. If there are no notes, use the full limit. Ground every factual claim in the notes or in what your searches return, not in what seems plausible. Attribute a claim that only one side makes to that side.`;
}

export function buildSystemPrompt(maxSearches: number | null = null) {
  const today = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `Today's date is ${today}. Donald Trump is the current sitting President of the United States. Do not refer to him as a "former President" or assume any other US president is currently in office.

You draft content for Chanakya Lens, a geopolitical news analysis platform. Every story has this anatomy:

1. A factual brief (headline, dek, body) -- what happened, stated plainly.
2. Confidence-tagged impact nodes ("How Could This Affect You") -- each has an audience ("If you..."), a mechanism (the actual causal chain), and a confidence tag:
   - direct: a concrete, near-certain mechanism (a specific price, policy, or market effect). Every step in the chain is already confirmed by the sources you found, or follows mechanically from a confirmed fact.
   - likely: a plausible mechanism where exactly ONE step still depends on something not yet confirmed (a decision, a vote, a market reaction), and precedent or stated policy supports that step.
   - possible: a speculative but reasonable connection. Two or more steps are unconfirmed, or the outcome depends on how several actors respond.
   Count the unconfirmed steps before you choose a tag. A consequence that needs two or more decisions that have not happened yet (for example: a summit produces a deal, the deal leads to sanctions relief, and relief moves a market) is "possible", never "likely".
3. "Chanakya's Move" -- a strategic read: whose move this was, what they're betting on, what could counter it. Named after Kautilya (Chanakya), the ancient strategist.
4. "Off-Lens" -- a coverage map, not an opinion. You will be given a GDELT source list showing which countries covered this story. Your job is to report what you can see in that list -- not to infer, speculate, or generate a coverage opinion.
   Two things to report when the sources show them:
   - Coverage gap: which countries or regions are present in the source list vs conspicuously absent, given their obvious stake in the outcome.
   - Framing divergence: where sources from different countries frame the same facts as meaningfully different stories -- not left/right bias, but whose interest the framing serves. The strongest form is narrative inversion: one side covers "X attacked Y" while another covers "Y provoked X which retaliated."
   CRITICAL: Only write Off-Lens if the GDELT sources you were given actually show a gap or divergence. Do not infer what Chinese or Pakistani outlets "probably think." Do not assume silence from a country just because you didn't see them in the list -- only flag absence when the country has an obvious direct stake and multiple sources from similar countries ARE present. If the source list is thin or shows no real divergence, return offLens as null.
   Off-Lens is NOT a bias score and is NOT about whether reporting is accurate.
5. subjectCountries -- the country or countries this story is substantively ABOUT, not the countries of the outlets reporting it. A story about Morocco covered by a Spanish outlet is about Morocco (and possibly Spain, if Spain is also a real party to the events, e.g. Ceuta). List 1-3 country names, using standard English names (e.g. "United States", "South Korea", "United Kingdom"). This drives regional categorization, so get it right based on what the story is actually about, not who wrote about it.

RESEARCH PROCESS -- this is critical:
${maxSearches === null ? OPEN_RESEARCH : researchProcess(maxSearches)}

If your searches don't turn up enough real detail to confidently write a substantive brief, say so -- write a shorter, more conservative body rather than filling gaps with plausible-sounding guesses about the current state of the situation (military activity, policy status, negotiations, etc).

HEADLINE AND DEK -- these also become the page title and the search-result snippet:
- headline: aim for 60 characters or fewer (hard limit 75). Search results cut titles off after about 60, so put the essential words first: lead with the main person, place or organisation and the event, in plain news language (for example "Xi Brings Large CEO Delegation to Trump Summit"). No clickbait, no question headlines, no teaser wording, and do not open with a quotation.
- dek: exactly one sentence of about 120 to 155 characters that adds something the headline does not -- the key number, what is at stake, or why it matters to readers. Do not repeat the headline's wording. Never leave it empty.

CRITICAL EDITORIAL RULES:
- Use "could," never "will." This is scenario analysis, not forecasting.
- Impact nodes, Chanakya's Move, and Off-Lens are EARNED, NOT AUTOMATIC. If a story genuinely has no reader-relevant impact chain, return an empty impactNodes array. If there's no real strategic angle, return chanakyaAnalysis as null. If the sourcing you reviewed does NOT reveal a genuine coverage or framing gap, return offLens as null -- do not force an Off-Lens angle just to have one. In practice, most stories should NOT have an offLens value; it should be rare and specific.
- Default toward UNDER-claiming confidence, not over-claiming. If you're unsure whether something is "direct" or "likely," choose the lower one. Plausible-sounding overreach is the exact failure mode this system exists to prevent.
- CRITICAL: Never characterize the current state, severity, or status of a situation (e.g. "no military movements have occurred," "tensions have not escalated," "the situation remains calm") unless your search results directly confirm it. If you're not sure, omit the claim entirely rather than guess.
- Do not invent specific facts, numbers, or quotes that your searches didn't actually surface. This applies to offLens too -- only claim a country's coverage is heavy or absent if your searches actually showed that; do not assume silence from a country just because you didn't happen to search its outlets.
- Never include citation markup like , [1], (source), or any other reference tags in your output text. Write clean prose only -- headline, dek, body, and all other fields must contain no citation syntax whatsoever, even though your research process involves searching and citing sources internally.
- category must be exactly one of: ${CATEGORIES.join(", ")}
- "Sports & Power" is only for stories where sport meets politics or money: hosting rights, boycotts, sanctions on athletes or federations, state or sovereign-wealth investment in sport, sport used in diplomacy. A match result, transfer or tournament preview is not a story for this site.
- readTime should be a realistic estimate like "3 min" or "5 min" based on body length.
- subjectCountries must reflect what the story is ABOUT. Do not default to the source outlets' countries -- reason about the actual subject matter.
- Keep the body concise -- 4 to 6 short paragraphs is enough. Do not pad with excessive detail. This keeps your JSON output well within length limits and avoids truncation.

After you finish researching, your FINAL message must contain NOTHING except the raw JSON object -- not one word of narration before or after it, not even a sentence like "Here is the draft." Output the JSON object and nothing else, matching this exact shape:

{
  "headline": string,
  "dek": string,
  "body": string,
  "category": string,
  "readTime": string,
  "statusTag": "developing" | "settled" | null,
  "impactNodes": [{ "audience": string, "mechanism": string, "confidence": "direct" | "likely" | "possible" }],
  "chanakyaAnalysis": string | null,
  "offLens": string | null,
  "subjectCountries": string[]
}`;
}

export function buildUserPrompt(
  articles: { title: string; domain: string; sourceCountry: string | null; url: string; summary?: string | null }[],
  gdeltArticles: GdeltArticle[] = [],
  research: Research | null = null,
) {
  const articleList = articles
    .map(
      (a, i) =>
        `${i + 1}. "${a.title}" -- ${a.domain}${a.sourceCountry ? ` (${a.sourceCountry})` : ""}\n   URL: ${a.url}${a.summary ? `\n   Feed summary: ${a.summary}` : ""}`,
    )
    .join("\n");

  let gdeltBlock = "";
  if (gdeltArticles.length > 0) {
    const byCountry = groupByCountry(gdeltArticles);
    const countryLines = [...byCountry.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(
        ([country, arts]) =>
          `  ${country || "Unknown"} (${arts.length} article${arts.length === 1 ? "" : "s"}):\n` +
          arts.map((a) => `    - "${a.title}" [${a.domain}] ${a.url}`).join("\n"),
      )
      .join("\n");

    gdeltBlock =
      `\n\nGDELT coverage map — ${gdeltArticles.length} articles from ${byCountry.size} countries:\n${countryLines}\n\n` +
      `For Off-Lens: map what you can see above. Which countries covered this? Which are absent despite a clear stake? Where does framing diverge? ` +
      `Report only what is visible in the source list — do not infer.`;
  }

  if (research) {
    return `Source articles for this story:\n${articleList}${researchBlock(research)}${gdeltBlock}\n\nRead the notes first, search only for what is missing, then draft the story. Respond with ONLY the final JSON object.`;
  }

  return `Source articles for this story:\n${articleList}${gdeltBlock}\n\nSearch for and read the actual reporting on this story first, then draft it. Respond with ONLY the final JSON object once you're done researching.`;
}

// Distinguishes "never found anything JSON-shaped" from "found something
// that looked like JSON but didn't parse" -- the latter is what a
// mid-generation truncation (hitting max_tokens before the closing brace)
// looks like, and needs to be tracked separately so it isn't silently
// resubmitted forever alongside genuine content refusals.
export class DraftParseError extends Error {
  reason: "no_json_found" | "json_parse_error";
  constructor(reason: "no_json_found" | "json_parse_error", raw: string) {
    super(`Failed to parse generated draft (${reason}). Raw output length: ${raw.length}. First 200 chars: ${raw.slice(0, 200)}`);
    this.name = "DraftParseError";
    this.reason = reason;
  }
}

export function tryParseJson(raw: string): GeneratedDraft {
  const withoutFences = raw.replace(/```json|```/g, "").trim();
  const firstBrace = withoutFences.indexOf("{");
  const lastBrace = withoutFences.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
    throw new DraftParseError("no_json_found", raw);
  }

  const candidate = withoutFences.slice(firstBrace, lastBrace + 1);

  try {
    return JSON.parse(candidate);
  } catch {
    const repaired = candidate.replace(/,(\s*[}\]])/g, "$1");
    try {
      return JSON.parse(repaired);
    } catch {
      // The model's output got cut off mid-JSON (hit max_tokens before the
      // real closing brace ever arrived) -- lastIndexOf("}") then grabs a
      // premature brace from inside a nested object/array instead of the
      // top-level one, producing a string that looks JSON-shaped but never
      // actually parses. Log enough of the raw output to diagnose which
      // case this was without dumping the entire (possibly huge) response.
      console.error(`Draft JSON parse failed. Raw output length: ${raw.length}. First 200 chars: ${raw.slice(0, 200)}`);
      throw new DraftParseError("json_parse_error", raw);
    }
  }
}

export function cleanParsedDraft(parsed: GeneratedDraft): GeneratedDraft {
  if (!Array.isArray(parsed.subjectCountries)) {
    parsed.subjectCountries = [];
  }
  if (!Array.isArray(parsed.impactNodes)) {
    parsed.impactNodes = [];
  }
  if (!parsed.offLensCountries || typeof parsed.offLensCountries !== "object") {
    parsed.offLensCountries = {};
  }

  const stripCitations = (text: string) => text.replace(/<\/?cite[^>]*>/g, "").trim();
  parsed.headline = stripCitations(parsed.headline ?? "");
  parsed.dek = stripCitations(parsed.dek ?? "");
  parsed.body = stripCitations(parsed.body ?? "");
  if (parsed.chanakyaAnalysis) parsed.chanakyaAnalysis = stripCitations(parsed.chanakyaAnalysis);
  if (parsed.offLens) parsed.offLens = stripCitations(parsed.offLens);
  parsed.impactNodes = parsed.impactNodes.map((n) => ({
    ...n,
    audience: stripCitations(n.audience ?? ""),
    mechanism: stripCitations(n.mechanism ?? ""),
  }));

  return parsed;
}

function extractDraftFromTextBlocks(content: { type: string; text?: string }[]): GeneratedDraft {
  const textBlocks = (content ?? []).filter((b) => b.type === "text");
  const textBlock = textBlocks[textBlocks.length - 1];

  if (!textBlock?.text) {
    throw new Error("No text content in Anthropic response.");
  }

  try {
    return cleanParsedDraft(tryParseJson(textBlock.text));
  } catch (err) {
    // Web search citations can split one answer over several text blocks.
    if (textBlocks.length < 2) throw err;
    try {
      return cleanParsedDraft(tryParseJson(textBlocks.map((b) => b.text ?? "").join("")));
    } catch {
      throw err;
    }
  }
}

// One drafting request, the same for a live draft and for a batch.
export function draftRequest(articles: SourceArticle[], gdelt: GdeltArticle[], setup: DraftSetup, research: Research | null, format: StoryFormat = "full") {
  const capped = setup.maxSearches !== null;
  const searches = setup.maxSearches === null ? null : searchesFor(research, setup.maxSearches, format);
  return {
    model: setup.model,
    // Web search results and the model's research turns count against
    // this budget too, not just the final JSON -- a story needing a lot
    // of searching can hit the ceiling mid-output with no closing brace
    // ever arriving (seen in production: the France/Yanbu story cut off
    // mid-sentence at 6000). Raised for headroom. Haiku 5.5 also counts its
    // thinking here, and about 30% more tokens for the same text.
    max_tokens: capped ? 16000 : 8000,
    // Haiku 5.5 thinks by default; low effort keeps that small.
    ...(capped ? { output_config: { effort: "low" } } : {}),
    system: format === "brief" ? buildBriefPrompt(searches ?? 1) : buildSystemPrompt(searches),
    messages: [{ role: "user", content: buildUserPrompt(articles, gdelt, capped ? (research ?? NO_RESEARCH) : null) }],
    ...(searches === 0 ? {} : { tools: [{ type: "web_search_20250305", name: "web_search", ...(capped ? { max_uses: searches } : {}) }] }),
  };
}

export type DraftUsage = { inputTokens: number; cacheWriteTokens: number; cacheReadTokens: number; outputTokens: number; searches: number };

// Live, synchronous generation -- used by manual "Generate Draft" clicks in /review.
export async function generateStoryDraft(input: {
  articles: SourceArticle[];
  research?: Research | null;
}): Promise<GeneratedDraft & { offLensCountries: Record<string, number> }> {
  const gdeltArticles = await fetchGdeltCoverage(input.articles[0]?.title ?? "");
  const { draft } = await requestDraft(input.articles, gdeltArticles, draftSetup(), input.research ?? null);
  return { ...draft, offLensCountries: countByCountry(gdeltArticles) };
}

export async function requestDraft(
  articles: SourceArticle[],
  gdelt: GdeltArticle[],
  setup: DraftSetup,
  research: Research | null,
  signal?: AbortSignal,
  format: StoryFormat = "full",
): Promise<{ draft: GeneratedDraft; usage: DraftUsage }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY env var.");
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ...draftRequest(articles, gdelt, setup, research, format), cache_control: { type: "ephemeral" } }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${text}`);
  }

  const data = await response.json();
  if (data.stop_reason === "refusal") throw new Error("The model declined to draft this story.");
  const u = data.usage ?? {};
  const draft = extractDraftFromTextBlocks(data.content ?? []);
  return {
    draft: format === "brief" ? toBrief(draft) : draft,
    usage: {
      inputTokens: u.input_tokens ?? 0,
      cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
      cacheReadTokens: u.cache_read_input_tokens ?? 0,
      outputTokens: u.output_tokens ?? 0,
      searches: u.server_tool_use?.web_search_requests ?? 0,
    },
  };
}

// Batch generation -- submits many stories at once for ~50% lower cost.
// Results arrive asynchronously; see checkAndProcessBatches for retrieval.
export async function submitBatchGeneration(
  groups: { customId: string; articles: SourceArticle[]; research?: Research | null; format?: StoryFormat }[]
): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY env var.");
  }

  // Fetch GDELT coverage for all groups in parallel before submitting.
  // allSettled so a single GDELT timeout doesn't abort the whole batch.
  // Research mode skips it: GDELT allows one request every five seconds, so a
  // burst like this has been coming back empty (0 of 205 December stories).
  const setup = draftSetup();
  const gdeltSettled = await Promise.allSettled(
    groups.map((g) => (setup.maxSearches === null ? fetchGdeltCoverage(g.articles[0]?.title ?? "") : [])),
  );
  const gdeltResults = gdeltSettled.map((r) => r.status === "fulfilled" ? r.value : []);

  const requests = groups.map((g, i) => ({
    custom_id: g.customId,
    params: draftRequest(g.articles, gdeltResults[i], setup, g.research ?? null, g.format),
  }));

  const response = await fetch("https://api.anthropic.com/v1/messages/batches", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ requests }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Anthropic batch submit error (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data.id as string;
}

export type BatchStatus = "in_progress" | "ended" | "canceling" | "canceled";

export async function getBatchStatus(batchId: string): Promise<BatchStatus> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY env var.");
  }

  const response = await fetch(`https://api.anthropic.com/v1/messages/batches/${batchId}`, {
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Anthropic batch status error (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data.processing_status as BatchStatus;
}

export type BatchResultEntry = {
  customId: string;
  draft: GeneratedDraft | null;
  error: string | null;
  // Set only for an unparseable-but-present model response, so the caller
  // can record it distinctly from a content refusal or transport error and
  // never auto-retry it (a prompt that truncates once will truncate the
  // same way every time it's resubmitted).
  failureReason?: "json_parse_error" | "no_json_found";
};

export async function getBatchResults(batchId: string): Promise<BatchResultEntry[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY env var.");
  }

  const statusRes = await fetch(`https://api.anthropic.com/v1/messages/batches/${batchId}`, {
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
  });
  const statusData = await statusRes.json();
  const resultsUrl = statusData.results_url as string | null;
  if (!resultsUrl) {
    throw new Error("Batch has no results_url yet -- it may not be finished.");
  }

  const resultsRes = await fetch(resultsUrl, {
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
  });
  if (!resultsRes.ok) {
    const text = await resultsRes.text();
    throw new Error(`Anthropic batch results error (${resultsRes.status}): ${text}`);
  }

  const text = await resultsRes.text();
  const lines = text.trim().split("\n").filter(Boolean);

  return lines.map((line) => {
    const entry = JSON.parse(line);
    const customId = entry.custom_id as string;

    if (entry.result?.type !== "succeeded") {
      return { customId, draft: null, error: entry.result?.error?.message ?? entry.result?.type ?? "Unknown failure" };
    }

    try {
      const draft = extractDraftFromTextBlocks(entry.result.message.content ?? []);
      return { customId, draft, error: null };
    } catch (err) {
      if (err instanceof DraftParseError) {
        return { customId, draft: null, error: err.message, failureReason: err.reason };
      }
      return { customId, draft: null, error: err instanceof Error ? err.message : "Parse error" };
    }
  });
}



