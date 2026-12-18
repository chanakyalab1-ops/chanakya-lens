import { describe, expect, it } from "vitest";
import { biggestMove } from "./marketWhy";

const NOW = Date.parse("2026-12-18T12:00:00Z");
const story = (slug: string, headline: string, daysAgo: number) => ({ slug, headline, dek: "", category: "Economy", publishedAt: new Date(NOW - daysAgo * 864e5).toISOString() });

describe("biggestMove", () => {
  it("is null when nothing moved enough", () => {
    expect(biggestMove([{ label: "GOLD", change_percent: 0.4 }, { label: "BRENT", change_percent: null }], [], NOW)).toBeNull();
  });
  it("picks the largest absolute move and a related recent story", () => {
    const out = biggestMove(
      [{ label: "GOLD", change_percent: 1.6 }, { label: "BRENT", change_percent: -3.2 }],
      [story("a", "Hormuz tanker traffic slows, oil jumps", 1), story("b", "Gold rally on dollar", 1)],
      NOW,
    );
    expect(out?.label).toBe("BRENT");
    expect(out?.story?.slug).toBe("a");
  });
  it("ignores stories older than three days, and still reports the move", () => {
    const out = biggestMove([{ label: "BRENT", change_percent: 2 }], [story("old", "Oil tanker news", 5)], NOW);
    expect(out).toEqual({ label: "BRENT", changePercent: 2, story: null });
  });
});
