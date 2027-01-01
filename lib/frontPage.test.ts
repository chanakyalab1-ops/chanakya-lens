import { describe, expect, it } from "vitest";
import { pickFront } from "./frontPage";
import { moveParts } from "./moveParts";
import type { Story } from "./stories";

const NOW = Date.parse("2026-12-31T12:00:00Z");
const words = ["Tariff", "Harbour", "Election", "Drought", "Satellite", "Railway", "Treaty", "Currency", "Refinery", "Hospital", "Glacier", "Embassy", "Copper", "Pipeline"];
const make = (i: number, o: Partial<Story> = {}) => ({
  slug: `s${i}`, headline: `${words[i]} ${words[i]}news ${words[i]}talk`, dek: "d", category: "Political", publishedAt: new Date(NOW - (i + 1) * 36e5).toISOString(), imageUrl: "https://x/y.jpg",
  impactNodes: [{ audience: "a", mechanism: "m", confidence: "direct" }], sources: [], ...o,
}) as unknown as Story;
const gap = { subjectCountries: ["Cuba"], offLensCountries: { "United States": 20, India: 20, France: 20 }, localCheck: { Cuba: 0 } };

describe("pickFront", () => {
  it("fills every slot without repeating a story", () => {
    const f = pickFront(words.map((_, i) => make(i, i % 2 ? gap : {})), NOW);
    const all = [f.lead, ...f.signal, ...f.gaps, ...f.more];
    expect(new Set(all).size).toBe(all.length);
    expect(f.signal).toHaveLength(5);
    expect(f.gaps).toHaveLength(3);
    expect(f.signal[4]).toBe(f.gapSlot);
  });
  it("when gaps are scarce, the Off-Lens panel gets them", () => {
    const f = pickFront(words.map((_, i) => make(i, i < 2 ? gap : {})), NOW);
    expect([...f.gaps].sort()).toEqual(["s0", "s1"]);
    expect(f.gapSlot).toBeNull();
    expect(f.signal).toHaveLength(5);
  });
  it("does not lead with a screenshot or logo when another story has a photo", () => {
    const png = { imageUrl: "https://x/shot.png?w=900" };
    const normal = pickFront(words.map((_, i) => make(i)), NOW).lead;
    const i = Number(normal!.slice(1));
    const f = pickFront(words.map((_, j) => make(j, j === i ? png : {})), NOW);
    expect(f.lead).not.toBe(normal);
    expect(f.signal).toContain(normal);
    expect(pickFront(words.map((_, j) => make(j, png)), NOW).lead).not.toBeNull();
  });
  it("works with no coverage gaps, and with nothing at all", () => {
    const f = pickFront(words.map((_, i) => make(i)), NOW);
    expect(f).toMatchObject({ gapSlot: null, gaps: [] });
    expect(f.signal).toHaveLength(5);
    expect(pickFront([], NOW)).toMatchObject({ lead: null, signal: [], more: [] });
  });
});

describe("moveParts", () => {
  it("labels exactly three paragraphs and leaves anything else alone", () => {
    expect(moveParts("A.\n\nB.\n\nC.")?.map((p) => p.label)).toEqual(["The move", "The bet", "What could counter it"]);
    expect(moveParts("One block.")).toBeNull();
    expect(moveParts("A.\n\nB.")).toBeNull();
  });
});
