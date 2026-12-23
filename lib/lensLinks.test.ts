import { describe, expect, it } from "vitest";
import { coCovered } from "./lensLinks";
import { getLensEntity } from "./lens";
import type { Story } from "./stories";

const s = (slug: string, headline: string) => ({ slug, headline, dek: "", publishedAt: "2026-11-01T00:00:00Z" }) as Story;

describe("coCovered", () => {
  it("links pages that share at least two stories, and skips itself and curated links", () => {
    const hormuz = getLensEntity("strait-of-hormuz")!;
    const stories = [
      s("a", "Hormuz tanker traffic falls as Taiwan chip fears grow"),
      s("b", "Hormuz shipping insurance jumps; TSMC orders shift"),
      s("c", "Hormuz reopens"),
    ];
    const out = coCovered(hormuz, stories);
    const slugs = out.map((o) => o.entity.slug);
    expect(slugs).not.toContain("strait-of-hormuz");
    expect(slugs).not.toContain("iran"); // already a curated link
    expect(out.every((o) => o.shared >= 2)).toBe(true);
  });
  it("returns nothing for a thin page", () => {
    expect(coCovered(getLensEntity("strait-of-hormuz")!, [s("a", "Hormuz")])).toEqual([]);
  });
});
