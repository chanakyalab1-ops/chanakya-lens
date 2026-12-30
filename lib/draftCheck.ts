// Plain checks on a drafted story, so two models' drafts can be compared on the
// same rules the editorial prompt sets. Pure: no network.
import type { GeneratedDraft } from "@/lib/anthropic-server";

export type DraftReport = {
  ok: boolean; // parsed and has a headline and body
  problems: string[];
  headlineLen: number;
  bodyWords: number;
  impactNodes: number;
  hasMove: boolean;
  hasOffLens: boolean;
  subjectCountries: number;
};

const CATEGORIES = ["Political", "Security & Conflict", "Trade & Tariffs", "Resources", "Tech & Regulation", "Sports & Power"];

export function checkDraft(d: GeneratedDraft | null, format: "full" | "brief" = "full"): DraftReport {
  const empty: DraftReport = { ok: false, problems: ["no usable draft"], headlineLen: 0, bodyWords: 0, impactNodes: 0, hasMove: false, hasOffLens: false, subjectCountries: 0 };
  if (!d || !d.headline || !d.body) return empty;
  const problems: string[] = [];
  const text = [d.headline, d.dek ?? "", d.body, d.chanakyaAnalysis ?? "", d.offLens ?? "", ...(d.impactNodes ?? []).map((n) => `${n.audience} ${n.mechanism}`)].join(" ");
  if (d.headline.length > 75) problems.push(`headline ${d.headline.length} chars (limit 75)`);
  const dekLen = (d.dek ?? "").length;
  if (dekLen && (dekLen < 90 || dekLen > 170)) problems.push(`dek ${dekLen} chars (aim 120-155)`);
  if (/\[\d+\]|\(source\)|<cite|https?:\/\//i.test(text)) problems.push("contains citation markup or a link");
  if (/\bwill\b/i.test((d.impactNodes ?? []).map((n) => n.mechanism).join(" "))) problems.push('impact text uses "will"');
  if (!CATEGORIES.includes(d.category)) problems.push(`category "${d.category}" not allowed`);
  const bodyWords = d.body.trim().split(/\s+/).length;
  if (format === "full" && bodyWords < 120) problems.push(`body only ${bodyWords} words`);
  if (format === "brief" && (bodyWords < 35 || bodyWords > 120)) problems.push(`body ${bodyWords} words (brief: aim 60-100)`);
  if (bodyWords > 700) problems.push(`body ${bodyWords} words (long)`);
  const badConf = (d.impactNodes ?? []).filter((n) => !["direct", "likely", "possible"].includes(n.confidence)).length;
  if (badConf) problems.push(`${badConf} impact node(s) with a bad confidence tag`);
  return {
    ok: true,
    problems,
    headlineLen: d.headline.length,
    bodyWords,
    impactNodes: d.impactNodes?.length ?? 0,
    hasMove: !!d.chanakyaAnalysis,
    hasOffLens: !!d.offLens,
    subjectCountries: d.subjectCountries?.length ?? 0,
  };
}
