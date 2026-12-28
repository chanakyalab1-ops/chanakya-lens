import { describe, expect, it } from "vitest";
import { storyCoverage, coverageLabel, coverageFinding } from "./coverageBar";

const src = (...cs: (string | null)[]) => ({ sources: cs.map((sourceCountry) => ({ url: "", title: "", domain: "x", sourceCountry, role: "source" as const })) });

describe("storyCoverage", () => {
  it("returns shares by country, biggest first, with Others", () => {
    const c = storyCoverage(src("India", "India", "US", "China", "UK", "France"))!;
    expect(c.countries).toBe(5);
    expect(c.sources).toBe(6);
    expect(c.parts[0]).toEqual({ country: "India", pct: 33 });
    expect(c.parts.at(-1)!.country).toBe("Others");
    expect(c.parts.reduce((n, p) => n + p.pct, 0)).toBe(100);
    expect(coverageLabel(c)).toContain("India 33%");
  });
  it("hides thin or one-country coverage", () => {
    expect(storyCoverage(src("India", "India", "India"))).toBeNull();
    expect(storyCoverage(src("India", "US"))).toBeNull();
    expect(storyCoverage(src(null, null, null))).toBeNull();
    expect(storyCoverage({})).toBeNull();
  });
});

const list = (...countries: (string | null)[]) => countries.map((c, i) => ({ url: `u${i}`, title: "t", domain: `d${i}.com`, sourceCountry: c, role: "source" as const }));

describe("coverageFinding", () => {
  it("says nothing with fewer than 5 mapped sources", () => {
    expect(coverageFinding({ sources: list("India", "United Kingdom", "Germany", "France"), subjectCountries: ["Pakistan"] })).toBeNull();
  });
  it("silent: the story is about a country none of the sources are from", () => {
    const f = coverageFinding({ sources: list("India", "United Kingdom", "Germany", "France", "United States"), subjectCountries: ["Pakistan"] });
    expect(f).toEqual({ kind: "silent", text: "None of the 5 sources are from Pakistan", short: "Pakistan not in the sources" });
  });
  it("says 'mapped sources' when some have no country", () => {
    const f = coverageFinding({ sources: [...list("India", "United Kingdom", "Germany", "France", "United States"), ...list(null, null)], subjectCountries: ["Pakistan"] });
    expect(f?.text).toBe("None of the 5 mapped sources are from Pakistan");
  });
  it("silent does not fire when a source is from the country", () => {
    expect(coverageFinding({ sources: list("India", "Pakistan", "Germany", "France", "United States"), subjectCountries: ["Pakistan"] })?.kind).not.toBe("silent");
  });
  it("ignores subject names it cannot place on the map", () => {
    expect(coverageFinding({ sources: list("India", "United Kingdom", "United States", "Israel", "Japan"), subjectCountries: ["Atlantis"] })).toBeNull();
  });
  it("lopsided: 60% or more from one region", () => {
    const f = coverageFinding({ sources: list("United Kingdom", "Germany", "France", "Italy", "Spain", "India", "United States"), subjectCountries: [] });
    expect(f).toEqual({ kind: "lopsided", text: "5 of 7 sources are from Europe", short: "5 of 7 sources from Europe" });
  });
  it("uses 'the Middle East' in the sentence", () => {
    const f = coverageFinding({ sources: list("Israel", "Iran", "Saudi Arabia", "Iraq", "Turkey", "India"), subjectCountries: [] });
    expect(f?.text).toBe("5 of 6 sources are from the Middle East");
    expect(f?.short).toBe("5 of 6 sources from the Middle East");
  });
  it("a balanced spread says nothing", () => {
    expect(coverageFinding({ sources: list("India", "United Kingdom", "United States", "Israel", "Japan", "Brazil"), subjectCountries: [] })).toBeNull();
  });
});
