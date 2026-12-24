import { describe, expect, it } from "vitest";
import { storyCoverage, coverageLabel } from "./coverageBar";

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
