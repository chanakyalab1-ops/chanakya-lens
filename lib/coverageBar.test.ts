import { describe, expect, it } from "vitest";
import { coverageFinding, storyReach } from "./coverageBar";

const list = (...countries: (string | null)[]) => countries.map((c, i) => ({ url: `u${i}`, title: "t", domain: `d${i}.com`, sourceCountry: c, role: "source" as const }));

describe("storyReach", () => {
  it("counts the wider search when there is one, by region", () => {
    const r = storyReach({ sources: list("India", "France"), offLensCountries: { "United States": 6, India: 3, Nepal: 1, Atlantis: 2 } })!;
    expect(r).toMatchObject({ outlets: 12, countries: 4, wide: true });
    expect(r.regions).toEqual([{ region: "Americas", n: 6 }, { region: "Asia", n: 4 }, { region: "Other", n: 2 }]);
  });
  it("falls back to the story's own sources when the wider count is smaller", () => {
    expect(storyReach({ sources: list("India", "France", "Japan", "Brazil"), offLensCountries: { India: 1 } })).toMatchObject({ outlets: 4, wide: false });
  });
  it("joins two names for one country and drops things that are not countries", () => {
    const r = storyReach({ offLensCountries: { UAE: 2, "United Arab Emirates": 1, India: 3, Africa: 4, Unknown: 9 } })!;
    expect(r.outlets).toBe(6);
    expect(r.byCountry).toEqual([["India", 3], ["United Arab Emirates", 3]]);
  });
  it("hides thin or one-country coverage", () => {
    expect(storyReach({ sources: list("India", "India", "India") })).toBeNull();
    expect(storyReach({ sources: list("India", "France") })).toBeNull();
    expect(storyReach({ sources: list(null, null, null) })).toBeNull();
    expect(storyReach({})).toBeNull();
  });
});

describe("coverageFinding", () => {
  const spread = { "United States": 40, India: 30, France: 30, Israel: 20 };
  const none = (...c: string[]) => Object.fromEntries(c.map((x) => [x, 0]));
  it("silent: careful words, and both names when two are missing", () => {
    const f = coverageFinding({ subjectCountries: ["Cuba", "Pakistan"], offLensCountries: spread, localCheck: none("Cuba", "Pakistan") })!;
    expect(f).toMatchObject({ kind: "silent", count: "120 outlets.", point: "None found from Cuba or Pakistan.", missing: ["Cuba", "Pakistan"] });
    expect(f.text).toBe("120 outlets. None found from Cuba or Pakistan.");
  });
  it("a wide count never claims silence unless that country's press was checked and had nothing", () => {
    const base = { subjectCountries: ["Cuba"], offLensCountries: spread };
    expect(coverageFinding(base)).toBeNull();
    expect(coverageFinding({ ...base, localCheck: { Cuba: 4 } })).toBeNull();
    expect(coverageFinding({ ...base, localCheck: none("Pakistan") })).toBeNull();
    expect(coverageFinding({ ...base, localCheck: none("Cuba"), sources: list("Cuba") })).toBeNull();
  });
  it("own sources: says nothing if one of them has no known country", () => {
    const five = list("India", "United Kingdom", "Germany", "Brazil", "Japan");
    expect(coverageFinding({ sources: five, subjectCountries: ["Pakistan"] })?.text).toBe("5 sources. None from Pakistan.");
    expect(coverageFinding({ sources: [...five, ...list(null)], subjectCountries: ["Pakistan"] })).toBeNull();
    expect(coverageFinding({ sources: five, subjectCountries: ["Atlantis"] })).toBeNull();
  });
  it("outside: mostly told by a country the story is not about", () => {
    const counts = { "United States": 60, India: 20, Japan: 20 };
    expect(coverageFinding({ subjectCountries: ["Mongolia"], offLensCountries: counts })).toMatchObject({ kind: "outside", text: "100 outlets. 60% are from the United States." });
    expect(coverageFinding({ subjectCountries: ["United States"], offLensCountries: { ...counts, France: 20 } })).toBeNull();
  });
  it("lopsided: 60% or more from one region", () => {
    expect(coverageFinding({ sources: list("United Kingdom", "Germany", "France", "Italy", "Spain", "India", "United States") })?.text).toBe("5 of 7 sources are from Europe.");
    expect(coverageFinding({ sources: list("Israel", "Iran", "Saudi Arabia", "Iraq", "Turkey", "India") })?.text).toBe("5 of 6 sources are from the Middle East.");
  });
  it("a region covering its own news is not a finding", () => {
    expect(coverageFinding({ sources: list("United Kingdom", "Germany", "France", "Italy", "Spain", "India", "United States"), subjectCountries: ["Germany"] })).toBeNull();
  });
  it("needs 5 sources, or 10 outlets from the wider search", () => {
    expect(coverageFinding({ sources: list("India", "United Kingdom", "Germany", "France"), subjectCountries: ["Pakistan"] })).toBeNull();
    expect(coverageFinding({ sources: list("India", "United Kingdom", "Germany", "France", "Japan"), subjectCountries: ["Pakistan"] })?.kind).toBe("silent");
    expect(coverageFinding({ subjectCountries: ["Pakistan"], offLensCountries: { India: 4, France: 3, Japan: 2 } })).toBeNull();
  });
  it("a balanced spread says nothing", () => {
    expect(coverageFinding({ subjectCountries: [], offLensCountries: spread })).toBeNull();
  });
});
