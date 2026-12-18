import { describe, expect, it } from "vitest";
import { BLIND_SPOT_PICKS, blindSpots } from "./blindSpots";

const NOW = Date.parse("2026-12-18T12:00:00Z");
const story = (slug: string, daysAgo: number, countries: (string | null)[]) => ({
  slug, headline: slug.toUpperCase(), publishedAt: new Date(NOW - daysAgo * 864e5).toISOString(), sources: countries.map((c) => ({ sourceCountry: c })),
});
const india = BLIND_SPOT_PICKS[0];
const europe = BLIND_SPOT_PICKS.find((p) => p.id === "europe")!;

describe("blindSpots", () => {
  it("lists stories with several outlets but none from the reader's country", () => {
    const out = blindSpots([story("a", 1, ["United States", "Qatar", "Japan", "France"]), story("b", 1, ["India", "Qatar", "Japan", "France"])], india, { now: NOW });
    expect(out.map((s) => s.slug)).toEqual(["a"]);
    expect(out[0].known).toBe(4);
  });
  it("skips stories with too few known outlets or that are too old", () => {
    const out = blindSpots([story("few", 1, ["Qatar", "Japan", null, "unknown"]), story("old", 9, ["Qatar", "Japan", "France", "Brazil"])], india, { now: NOW });
    expect(out).toEqual([]);
  });
  it("works for a region and ranks by outlet count", () => {
    const out = blindSpots([story("small", 1, ["India", "China", "Japan", "Brazil"]), story("big", 2, ["India", "China", "Japan", "Brazil", "Qatar"]), story("eu", 1, ["India", "France", "Japan", "Brazil"])], europe, { now: NOW });
    expect(out.map((s) => s.slug)).toEqual(["big", "small"]);
  });
  it("respects the limit", () => {
    const many = Array.from({ length: 6 }, (_, i) => story("s" + i, 1, ["China", "Japan", "Brazil", "Qatar"]));
    expect(blindSpots(many, india, { now: NOW, limit: 2 })).toHaveLength(2);
  });
});
