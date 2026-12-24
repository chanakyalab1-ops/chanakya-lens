import { describe, expect, it } from "vitest";
import { splitLeftOut, buildCheckPromptDocs, buildPrompt, citedDocs, deskDocs, hubDocs, scoreDocs, storyDocs, stripCitations } from "./askDocs";
import { getLensEntity } from "./lens";
import type { Story } from "./stories";

const story = (slug: string, headline: string, extra: Partial<Story> = {}) => ({ slug, headline, dek: "", category: "World", publishedAt: "2026-12-01T00:00:00Z", ...extra }) as Story;

describe("askDocs", () => {
  const docs = [
    ...storyDocs([
      story("a", "Hormuz tanker traffic slows as oil prices jump", { chanakyaAnalysis: "Insurers raise war-risk premiums" }),
      story("b", "Rupee falls against the dollar"),
    ]),
    ...hubDocs([getLensEntity("strait-of-hormuz")!]),
    ...deskDocs([{ slug: "p", title: "Why chips matter", summary: "Semiconductor supply", body: "Taiwan makes most advanced chips" }]),
  ];
  it("finds the right docs across kinds and ignores unrelated questions", () => {
    const hits = scoreDocs("What happens to oil if the Strait of Hormuz closes?", docs);
    expect(hits.map((d) => d.id)).toContain("story-a");
    expect(hits.map((d) => d.id)).toContain("hub-strait-of-hormuz");
    expect(hits.map((d) => d.id)).not.toContain("story-b");
    expect(scoreDocs("Who won the cricket match yesterday?", docs)).toEqual([]);
    expect(scoreDocs("   ", docs)).toEqual([]);
  });
  it("finds Analyst Desk pieces", () => {
    expect(scoreDocs("Who makes advanced chips in Taiwan?", docs).map((d) => d.id)).toContain("desk-p");
  });
  it("builds a grounded prompt and reads citations back", () => {
    const hits = scoreDocs("Hormuz oil prices", docs);
    const { system, user } = buildPrompt("Hormuz oil prices", hits);
    expect(system).toContain("ONLY");
    expect(user).toContain("[story-a]");
    expect(user.endsWith("Reader's question: Hormuz oil prices")).toBe(true);
    const cited = citedDocs("Traffic slowed [story-a] and [hub-strait-of-hormuz]. Also [nope] [story-a]", hits);
    expect(cited.map((d) => d.id)).toEqual(["story-a", "hub-strait-of-hormuz"]);
    expect(stripCitations("Traffic slowed [story-a] a lot [hub-x].")).toBe("Traffic slowed a lot.");
  });
  it("builds a claim-check prompt with the verdict shape", () => {
    const hits = scoreDocs("Hormuz oil prices", docs);
    const { system, user } = buildCheckPromptDocs("Oil prices fell after Hormuz reopened", hits);
    expect(system).toContain("SUPPORTED, CONTRADICTED, PARTLY, NOT COVERED");
    expect(user).toContain("[story-a]");
    expect(user.endsWith("Claim: Oil prices fell after Hormuz reopened")).toBe(true);
  });
  it("handles several ids in one bracket and splits Left out", () => {
    const hits = scoreDocs("Hormuz oil prices", docs);
    expect(citedDocs("Slowed [story-a, hub-strait-of-hormuz] a lot.", hits).map((d) => d.id)).toEqual(["story-a", "hub-strait-of-hormuz"]);
    expect(stripCitations("Slowed [story-a, hub-strait-of-hormuz] a lot.")).toBe("Slowed a lot.");
    expect(splitLeftOut("Nothing says that. Left out: nothing notable")).toEqual({ main: "Nothing says that.", leftOut: null });
    expect(splitLeftOut("It rose. Left out: the 2019 attacks.")).toEqual({ main: "It rose.", leftOut: "the 2019 attacks" });
    expect(splitLeftOut("Plain answer")).toEqual({ main: "Plain answer", leftOut: null });
  });
});
