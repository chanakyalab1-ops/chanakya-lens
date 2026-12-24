import { describe, expect, it } from "vitest";
import { landPath, mapDots, MAP_W, MAP_H } from "./worldMap";
import type { Story } from "./stories";

const now = Date.parse("2026-12-20T00:00:00Z");
const s = (slug: string, headline: string, daysAgo: number, extra: Partial<Story> = {}) =>
  ({ slug, headline, dek: "", publishedAt: new Date(now - daysAgo * 864e5).toISOString(), ...extra }) as Story;

describe("worldMap", () => {
  it("draws land", () => {
    expect(landPath().length).toBeGreaterThan(1000);
  });
  it("puts dots only where this week had stories, inside the map", () => {
    const dots = mapDots(
      [
        s("a", "Hormuz tanker traffic slows", 1, { status: "developing" }),
        s("b", "Iran talks stall", 2, { subjectCountries: ["Iran"] }),
        s("c", "Old news about Japan", 30, { subjectCountries: ["Japan"] }),
        s("d", "US tariffs on India", 1, { subjectCountries: ["United States", "India"] }),
      ],
      now,
    );
    const names = dots.map((d) => d.name);
    expect(names).toContain("Strait of Hormuz");
    expect(names).toContain("Iran");
    expect(names).toContain("United States");
    expect(names).not.toContain("Japan");
    expect(dots.find((d) => d.slug === "strait-of-hormuz")!.developing).toBe(true);
    for (const d of dots) {
      expect(d.x).toBeGreaterThan(0); expect(d.x).toBeLessThan(MAP_W);
      expect(d.y).toBeGreaterThan(0); expect(d.y).toBeLessThan(MAP_H);
    }
  });
});
