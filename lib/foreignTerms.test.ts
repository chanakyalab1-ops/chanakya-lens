import { afterEach, describe, expect, it, vi } from "vitest";
import { gzipSync } from "node:zlib";
import { cleanTerms, ForeignMatcher, translateStory } from "./foreignTerms";
import { summarise } from "./coverageSummary";
import { findCoverage } from "./wideCoverage";

const a = (lang: string, title: string, domain: string, summary = "") => ({ lang, title, domain, summary, url: `https://${domain}/a` });
const terms = {
  de: { names: ["Leverkusen"], words: ["einsturz", "Tote"] },
  ar: { names: ["ليفركوزن"], words: ["انهيار"] },
  zh: { names: ["勒沃库森"], words: ["倒塌"] },
  tr: { names: ["Iran"], words: ["SALDIRI"] },
};

describe("other languages", () => {
  it("needs a name and what happened, in any script", () => {
    const m = new ForeignMatcher([{ id: "s", terms }]);
    m.add([
      a("de", "Acht Tote nach Hauseinsturz in Leverkusen", "a.de"),
      a("de", "Leverkusen verliert gegen Bayern", "b.de"),
      a("de", "Hauseinsturz in Köln", "c.de"),
      a("ar", "ارتفاع ضحايا انهيار مبنى في ليفركوزن", "d.ar"),
      a("zh", "德国勒沃库森一栋楼倒塌", "e.cn"),
      a("tr", "Tiran'da saldırı", "f.tr"),
      a("tr", "İran'a saldırı", "g.tr"),
      a("fr", "Leverkusen einsturz", "h.fr"),
    ]);
    expect(m.results().get("s")!.map((x) => x.domain).sort()).toEqual(["a.de", "d.ar", "e.cn", "g.tr"]);
  });
  it("drops malformed words, and treats symbols as plain text", () => {
    expect(cleanTerms(null)).toEqual({});
    expect(cleanTerms({ de: { names: ["A", 5, "Köln"], words: [] }, xx: { names: ["abc"], words: ["abc"] }, fr: { names: ["S-400 (x"], words: ["F-35"] } })).toEqual({ fr: { names: ["S-400 (x"], words: ["F-35"] } });
    expect(() => new ForeignMatcher([{ id: "s", terms: { fr: { names: ["S-400 (x", "a+b*"], words: ["[z"] } } }]).add([a("fr", "S-400 (x [z", "a.fr")])).not.toThrow();
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("reports an unusable answer instead of saving it", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubGlobal("fetch", async () => Response.json({ stop_reason: "max_tokens", content: [{ type: "text", text: "{}" }] }));
    await expect(translateStory({ headline: "x" }, AbortSignal.timeout(500))).rejects.toThrow("max_tokens");
  });
  it("reads them from GDELT's files and lists them after the English ones", async () => {
    const l = (lang: string, title: string, domain: string) => JSON.stringify({ url: `https://${domain}/a`, domain, title, desc: "", lang }).replace(/":"/g, '": "');
    const noise = Array.from({ length: 40 }, (_, i) => l("en", `Village${i} council approves budget${i} repairs${i}`, `n${i}.com`));
    const gz = gzipSync([l("de", "Hauseinsturz in Leverkusen", "a.de"), l("en", "Leverkusen apartment building collapse kills eight", "b.com"), l("nl", "Leverkusen einsturz", "c.nl"), ...noise].join("\n"));
    vi.stubGlobal("fetch", async () => new Response(gz));
    const { found } = await findCoverage([{ id: "s", articles: [{ title: "Leverkusen apartment building collapse" }], terms }], 1, AbortSignal.timeout(3000));
    const s = summarise(found.get("s")!, new Map([["a.de", "Germany"], ["b.com", "United States"]]), "now");
    expect(s.items.map((i) => [i.domain, i.lang])).toEqual([["b.com", undefined], ["a.de", "de"]]);
    expect(s).toMatchObject({ outlets: 2, languages: 2, countries: { Germany: 1, "United States": 1 } });
  });
});
