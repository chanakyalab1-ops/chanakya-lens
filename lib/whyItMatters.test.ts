import { describe, expect, it } from "vitest";
import { whyItMatters } from "./whyItMatters";

describe("whyItMatters", () => {
  it("uses the most certain impact", () => {
    const line = whyItMatters({ impactNodes: [{ confidence: "possible", audience: "a", mechanism: "Later effect." }, { confidence: "direct", audience: "b", mechanism: "Fuel costs rise for importers." }] });
    expect(line).toBe("Fuel costs rise for importers.");
  });
  it("is null with no impact analysis", () => {
    expect(whyItMatters({})).toBeNull();
    expect(whyItMatters({ impactNodes: [] })).toBeNull();
    expect(whyItMatters({ impactNodes: [{ confidence: "direct", audience: "a", mechanism: "  " }] })).toBeNull();
  });
  it("cuts long text at a word and adds an ellipsis", () => {
    const long = "Refiners in India and Japan face higher crude costs as insurers raise war-risk premiums on every tanker crossing the strait this month.";
    const line = whyItMatters({ impactNodes: [{ confidence: "direct", audience: "a", mechanism: long }] }, 60)!;
    expect(line.length).toBeLessThanOrEqual(61);
    expect(line.endsWith("…")).toBe(true);
    expect(long.startsWith(line.slice(0, -1))).toBe(true);
  });
});
