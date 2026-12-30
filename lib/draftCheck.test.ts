import { describe, expect, it } from "vitest";
import { checkDraft } from "./draftCheck";
import type { GeneratedDraft } from "./anthropic-server";

const words = (n: number) => Array(n).fill("word").join(" ");
const good = (over: Partial<GeneratedDraft> = {}): GeneratedDraft => ({
  headline: "Tanker struck near Hormuz as oil jumps", dek: "x".repeat(130), body: words(300), category: "Security & Conflict", readTime: "3 min",
  statusTag: "developing", impactNodes: [{ audience: "If you import fuel", mechanism: "Prices could rise", confidence: "likely" }],
  chanakyaAnalysis: "A move.", offLens: null, subjectCountries: ["Iran"], ...over,
} as GeneratedDraft);

describe("checkDraft", () => {
  it("a clean draft has no problems", () => expect(checkDraft(good()).problems).toEqual([]));
  it("no draft is not ok", () => expect(checkDraft(null).ok).toBe(false));
  it("flags a long headline, citation markup, 'will', bad category and short body", () => {
    const r = checkDraft(good({ headline: "h".repeat(80), body: `${words(50)} [1]`, category: "Sport", impactNodes: [{ audience: "a", mechanism: "Prices will rise", confidence: "sure" as never }] }));
    expect(r.problems.join("|")).toMatch(/headline 80/);
    expect(r.problems.join("|")).toMatch(/citation/);
    expect(r.problems.join("|")).toMatch(/will/);
    expect(r.problems.join("|")).toMatch(/category/);
    expect(r.problems.join("|")).toMatch(/body only/);
    expect(r.problems.join("|")).toMatch(/confidence/);
  });
});
