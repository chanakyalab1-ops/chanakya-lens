import { describe, expect, it } from "vitest";
import { timelineMonths } from "./timeline";

const s = (slug: string, publishedAt: string) => ({ slug, headline: slug.toUpperCase(), publishedAt });

describe("timelineMonths", () => {
  it("groups by month, newest first", () => {
    const out = timelineMonths([s("a", "2026-10-03T10:00:00Z"), s("b", "2026-11-20T10:00:00Z"), s("c", "2026-11-02T10:00:00Z")]);
    expect(out.map((m) => m.label)).toEqual(["November 2026", "October 2026"]);
    expect(out[0].items.map((i) => i.slug)).toEqual(["b", "c"]);
    expect(out[0].items[0].day).toBe("20 Nov");
  });
  it("skips unreadable dates and respects the cap", () => {
    expect(timelineMonths([s("a", "nonsense")])).toEqual([]);
    const many = Array.from({ length: 10 }, (_, i) => s(`x${i}`, `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
    expect(timelineMonths(many, 4).flatMap((m) => m.items)).toHaveLength(4);
  });
});
