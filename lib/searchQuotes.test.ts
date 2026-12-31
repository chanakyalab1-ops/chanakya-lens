import { afterEach, describe, expect, it, vi } from "vitest";
import { searchQuotes } from "./anthropic-server";
import { factScore, parseAudit, quoteSources } from "./factCheck";
import { researchStory } from "./research";

const cite = { type: "web_search_result_location", url: "https://www.nbcnews.com/a", title: "Airline checks", cited_text: "Israel has tightened crew vetting for foreign airlines flying to the country." };
const blocks = [
  { type: "web_search_tool_result", content: [{ type: "web_search_result", url: "https://apnews.com/b", title: "Pilot suspended by Oman Air in 2024", encrypted_content: "x" }] },
  { type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
  { type: "text", text: "Model's own words", citations: [cite, cite] },
  { type: "text", text: "no citations", citations: null },
];
const read = { domain: "good.com", text: "The co-pilot will stand trial in Abu Dhabi on terrorism charges." };

describe("search passages in the fact check", () => {
  it("keeps cited passages and page titles, never the model's own words", () => {
    const q = searchQuotes(blocks);
    expect(q.map((x) => x.text || x.title)).toEqual([cite.cited_text, "Pilot suspended by Oman Air in 2024"]);
    expect(JSON.stringify(q)).not.toContain("own words");
  });
  it("supports a claim proved by a search, says so, and still rejects made-up proof", () => {
    const sources = [read, ...quoteSources(searchQuotes(blocks))];
    const claims = parseAudit(JSON.stringify({ claims: [
      { claim: "Vetting tightened", status: "supported", source: "nbcnews.com", evidence: "Israel has tightened crew vetting for foreign airlines" },
      { claim: "Trial", status: "supported", source: "good.com", evidence: "will stand trial in Abu Dhabi on terrorism charges" },
      { claim: "Invented", status: "supported", source: "nbcnews.com", evidence: "the pilot confessed to everything in court today" },
    ] }), sources);
    expect(claims.map((c) => [c.status, !!c.searched])).toEqual([["supported", true], ["supported", false], ["unsupported", false]]);
    expect(factScore({ claims: claims.slice(0, 2), missingNumbers: [], missingQuotes: [] })).toBe(100);
  });
  it("ignores malformed input", () => {
    expect(quoteSources(undefined)).toEqual([]);
    expect(quoteSources([null, { url: 5 }, { url: "https://a.com/x" }])).toEqual([]);
  });
});

describe("reading further down the list", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("tries the next outlets when the first ones refuse, and stops when it has enough", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      const { hostname, pathname } = new URL(u);
      if (pathname === "/robots.txt") return new Response(Number(hostname.match(/\d+/)![0]) < 8 ? "User-agent: ClaudeBot\nDisallow: /" : "");
      asked.push(hostname);
      return new Response(`<article>${Array.from({ length: 12 }, (_, i) => `<p>${i} Officials at ${hostname} said the trial would open in the capital next month after the review.</p>`).join("")}</article>`, { headers: { "content-type": "text/html" } });
    });
    const arts = Array.from({ length: 25 }, (_, i) => ({ title: `T${i}`, domain: `s${i}.com`, url: `https://s${i}.com/a` }));
    const r = await researchStory(arts, [], { maxArticles: 3 });
    expect(r.notes.map((n) => n.domain)).toEqual(["s8.com", "s9.com", "s10.com"]);
    expect(asked).toHaveLength(8);
  });
});
