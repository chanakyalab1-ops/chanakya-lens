import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));
vi.mock("./proposalActions", () => ({ approveProposals: vi.fn(), skipProposals: vi.fn() }));
import { FactFlags, isClean } from "./FactFlags";
import { ProposalList } from "./proposals/ProposalList";

const claim = (status: string, text: string) => ({ claim: text, status, source: "a.com", evidence: "proof words here" });
const flags = (claims: unknown[], missingNumbers: string[] = []) => ({ version: 2, read: ["a.com"], claims, missingNumbers, missingQuotes: [] });

describe("FactFlags", () => {
  it("shows what needs checking, conflicts first", () => {
    const html = renderToString(<FactFlags flags={flags([claim("unsupported", "Loose one"), claim("contradicted", "Wrong one"), claim("supported", "Fine one")], ["15"])} />);
    expect(html.indexOf("Wrong one")).toBeLessThan(html.indexOf("Loose one"));
    expect(html).toContain("Numbers to check");
  });
  it("only calls a draft clean when a real check found nothing", () => {
    expect(isClean(flags([claim("supported", "x")]))).toBe(true);
    expect(isClean(flags([claim("supported", "x")], ["15"]))).toBe(false);
    expect(isClean({ claims: [{ verified: false }], overall_score: 25 })).toBe(false);
    expect(isClean(null)).toBe(false);
  });
  it("never calls an unchecked draft clean", () => {
    const f = { ...flags([]), error: "Daily limit" };
    expect(isClean(f)).toBe(false);
    const html = renderToString(<FactFlags flags={f} />);
    expect(html).toContain("Daily limit");
    expect(html).not.toContain("Every claim was found");
  });
  it("shows nothing for the old checks that never ran", () => expect(renderToString(<FactFlags flags={{ claims: [], overall_score: 25 }} />)).toBe(""));
});

describe("ProposalList", () => {
  const p = { id: "1", candidateIds: ["1"], headline: "H", outlets: 3, countries: 2, newestAt: null, sources: [] };
  it("offers the balanced daily mix", () => {
    const html = renderToString(<ProposalList proposals={[p]} categories={{ "1": "Political" }} weekly={{}} />);
    expect(html).toContain("mix (");
  });
});
