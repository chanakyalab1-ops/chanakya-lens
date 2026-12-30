import { describe, expect, it } from "vitest";
import { buildBriefPrompt, draftRequest, researchSetup, searchesFor, toBrief, type GeneratedDraft } from "./anthropic-server";
import { independentReports } from "./research";

const words = (seed: string, n = 80) => Array.from({ length: n }, (_, i) => `${seed}${i}`).join(" ");
const note = (domain: string, text: string) => ({ domain, title: "t", text });
const r = (...notes: ReturnType<typeof note>[]) => ({ notes, past: [], skipped: [] });
const wire = words("wire");

describe("separate reports", () => {
  it("counts the same agency text in two outlets once", () => {
    expect(independentReports([note("a.com", wire), note("b.com", `${wire} ${words("extra", 20)}`)])).toBe(1);
    expect(independentReports([note("a.com", wire), note("b.com", words("own"))])).toBe(2);
    expect(independentReports([note("a.com", wire), note("a.com", words("own"))])).toBe(1);
  });
  it("does not cut searches because of a copy", () => {
    expect(searchesFor(r(note("a.com", wire), note("b.com", wire)), 3)).toBe(3);
    expect(searchesFor(r(note("a.com", wire), note("b.com", words("own"))), 3)).toBe(2);
  });
});

describe("briefs", () => {
  it("need no paid search once two separate reports were read, else one", () => {
    expect(searchesFor(r(note("a.com", wire), note("b.com", words("own"))), 3, "brief")).toBe(0);
    expect(searchesFor(r(note("a.com", wire), note("b.com", wire)), 3, "brief")).toBe(1);
    expect(searchesFor(null, 3, "brief")).toBe(1);
  });
  it("send no search tool at all when none is allowed", () => {
    const free = draftRequest([], [], researchSetup(), r(note("a.com", wire), note("b.com", words("own"))), "brief");
    expect(free.tools).toBeUndefined();
    expect(free.system).not.toContain("web_search");
    const paid = draftRequest([], [], researchSetup(), null, "brief");
    expect(paid.tools?.[0]).toMatchObject({ max_uses: 1 });
    expect(paid.system).toContain("hard limit of 1 search:");
  });
  it("carry no analysis, whatever the model returns", () => {
    expect(buildBriefPrompt(0)).not.toContain("impactNodes");
    const d = { headline: "h", body: "b", impactNodes: [{}], chanakyaAnalysis: "x", offLens: "y" } as unknown as GeneratedDraft;
    expect(toBrief(d)).toMatchObject({ impactNodes: [], chanakyaAnalysis: null, offLens: null });
  });
});
