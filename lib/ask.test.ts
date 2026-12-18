import { describe, expect, it } from "vitest";
import { buildAskPrompt, citedSlugs, cleanQuestion, pickRelevant, QUESTION_MAX } from "./ask";

const stories = [
  { slug: "hormuz-oil", headline: "Tanker traffic through Hormuz slows", dek: "Oil exports delayed", category: "Resources" },
  { slug: "peru-cabinet", headline: "Peru reshuffles its cabinet", dek: "New ministers sworn in", category: "Political" },
];

describe("pickRelevant", () => {
  it("returns stories sharing words with the question", () => {
    expect(pickRelevant("What is happening with Hormuz oil?", stories).map((s) => s.slug)).toEqual(["hormuz-oil"]);
  });
  it("returns nothing for an unrelated question", () => {
    expect(pickRelevant("How do I bake bread", stories)).toEqual([]);
  });
});

describe("citations", () => {
  it("keeps only provided slugs, once each", () => {
    expect(citedSlugs("Slowed [hormuz-oil] and again [hormuz-oil] but [made-up].", stories)).toEqual(["hormuz-oil"]);
  });
});

describe("helpers", () => {
  it("cleans and limits the question", () => {
    expect(cleanQuestion("  a \n b ")).toBe("a b");
    expect(cleanQuestion("x".repeat(1000))).toHaveLength(QUESTION_MAX);
  });
  it("builds a prompt that forbids outside knowledge", () => {
    expect(buildAskPrompt("q", stories).system).toContain("ONLY");
  });
});

import { buildCheckPrompt, parseVerdict } from "./ask";
describe("claim check", () => {
  it("reads the verdict from the first line", () => {
    expect(parseVerdict("SUPPORTED\nThe stories agree [a].\nLeft out: nothing notable")).toEqual({ verdict: "SUPPORTED", text: "The stories agree [a].\nLeft out: nothing notable" });
    expect(parseVerdict("contradicted.\nNo.").verdict).toBe("CONTRADICTED");
    expect(parseVerdict("PARTLY\nx").verdict).toBe("PARTLY");
  });
  it("never reads a malformed reply as a confirmation", () => {
    expect(parseVerdict("Yes, that is true.").verdict).toBe("NOT COVERED");
    expect(parseVerdict("").verdict).toBe("NOT COVERED");
  });
  it("builds a prompt that limits the model to the stories", () => {
    const p = buildCheckPrompt("India banned oil", [{ slug: "s1", headline: "H", dek: "D", category: "c" }]);
    expect(p.system).toMatch(/ONLY/);
    expect(p.user).toContain("[s1] H");
    expect(p.user).toContain("Claim: India banned oil");
  });
});
