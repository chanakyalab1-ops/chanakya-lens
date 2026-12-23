import { describe, expect, it } from "vitest";
import { outletStats, normDomain } from "./sourceStats";
import type { Story } from "./stories";

const st = (slug: string, publishedAt: string, domains: [string, string | null, "primary" | "local" | "international" | "source"][], extra: Partial<Story> = {}) =>
  ({ slug, publishedAt, category: "World", headline: slug, dek: "", body: "", readTime: "", sources: domains.map(([domain, sourceCountry, role]) => ({ url: "", title: "", domain, sourceCountry, role })), ...extra }) as Story;

describe("outletStats", () => {
  it("counts stories per outlet once, merging www", () => {
    const out = outletStats([
      st("a", "2026-11-01T00:00:00Z", [["www.reuters.com", "United Kingdom", "primary"], ["reuters.com", "United Kingdom", "source"], ["bbc.com", "United Kingdom", "local"]]),
      st("b", "2026-11-05T00:00:00Z", [["reuters.com", "United Kingdom", "primary"]], { subjectCountries: ["Iran"] }),
    ]);
    const r = out.find((o) => o.domain === "reuters.com")!;
    expect(r.stories).toBe(2);
    expect(r.soleSource).toBe(1);
    expect(r.roles.primary).toBe(2);
    expect(r.slugs).toEqual(["b", "a"]);
    expect(r.subjectCountries).toEqual([["Iran", 1]]);
    expect(out[0].domain).toBe("reuters.com");
  });
  it("handles stories with no sources", () => {
    expect(outletStats([st("a", "2026-11-01T00:00:00Z", [])])).toEqual([]);
    expect(normDomain(" WWW.Hindu.com ")).toBe("hindu.com");
  });
});
