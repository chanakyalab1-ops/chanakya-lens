import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoverageMatcher, fileUrls, findCoverage, parseArticleList, parseCountries } from "./wideCoverage";
import { reportKey, summarise } from "./coverageSummary";
import { blindSpots, BLIND_SPOT_PICKS } from "./blindSpots";
import { coverageFinding } from "./coverageBar";

const line = (title: string, domain: string, o: Record<string, string> = {}) => `{ "date": "x", "url": "${o.url ?? `https://${domain}/a`}", "domain": "${domain}", "title": "${title}", "desc": "${o.desc ?? ""}", "lang": "${o.lang ?? "en"}", "author": "" }`;
const noise = Array.from({ length: 60 }, (_, i) => ({ title: `Village${i} council approves budget${i} repairs${i}`, url: `https://n${i}.com`, domain: `n${i}.com`, summary: "" }));
const art = (title: string, domain: string) => ({ title, url: `https://${domain}/a`, domain, summary: "" });
const target = { id: "s", articles: [{ title: "Pilot charged over attempted flydubai hijacking" }] };

describe("GDELT files", () => {
  it("lists the files GDELT writes, inside the window only", () => {
    const u = fileUrls(1, Date.UTC(2026, 11, 30, 10, 20));
    expect(u.map((x) => x.match(/gal\/\d{8}(\d{4})/)![1]).sort()).toEqual(["0931", "0932", "0946", "0947", "1001", "1002", "1016", "1017"]);
  });
  it("keeps English articles and survives broken lines", () => {
    const gz = gzipSync([line("Good story", "www.A.com"), line("Hola", "b.es", { lang: "es" }), '{"lang": "en", broken', line("Copy", "c.com", { url: "http://c.com/news/279534439/x" })].join("\n"));
    expect(parseArticleList(gz)).toEqual([{ title: "Good story", url: "https://www.A.com/a", domain: "a.com", summary: "", at: "x" }]);
  });
  it("reads the country list", () => expect(parseCountries("a.it\tIT\tItaly\nbad\n").get("a.it")).toBe("Italy"));
});

describe("matching", () => {
  it("takes the same event, one article per outlet, and leaves similar ones out", () => {
    const m = new CoverageMatcher([target], noise);
    m.add([art("Flydubai pilot charged over hijacking attempt", "a.com"), art("Pilot charged over attempted flydubai hijacking", "a.com"), art("Pilot killed in plane crash near airport", "b.com"), ...noise]);
    const r = m.results().get("s")!;
    expect(r.map((x) => x.domain)).toEqual(["a.com"]);
    expect(r[0].match).toBeGreaterThan(0.9);
  });
  afterEach(() => vi.unstubAllGlobals());
  it("copes when files are missing or all unreachable", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await findCoverage([target], 2, AbortSignal.timeout(1000))).toMatchObject({ files: 0, articles: 0 });
  });
});

describe("summary", () => {
  it("counts reprints as one report, and shows each country first", () => {
    expect(reportKey("Truce begins today | KTVX News")).toBe(reportKey("Truce begins today - The Sun"));
    const f = [["Truce begins today | A", "a.com"], ["Truce begins today - B", "b.com"], ["Kyiv confirms swap", "c.com"], ["Truce begins today", "d.in"]].map(([t, d]) => ({ ...art(t, d), match: 0.5 }));
    const s = summarise(f, new Map([["a.com", "United States"], ["b.com", "United States"], ["c.com", "United States"], ["d.in", "India"]]), "now");
    expect(s).toMatchObject({ outlets: 4, reports: 2, countries: { "United States": 3, India: 1 } });
    expect(s.items.map((i) => i.domain)).toEqual(["a.com", "d.in", "c.com", "b.com"]);
  });
});

describe("no false silence", () => {
  const sources = ["United States", "United States", "France", "Germany", "Japan"].map((c) => ({ sourceCountry: c, domain: "x.com", title: "", url: "", role: "source" as const }));
  it("does not say a country is absent when the wider search found it", () => {
    const base = { sources, subjectCountries: ["India"] };
    expect(coverageFinding(base)?.kind).toBe("silent");
    expect(coverageFinding({ ...base, offLensCountries: { India: 2 } })?.kind).not.toBe("silent");
    const s = { slug: "s", headline: "h", publishedAt: new Date().toISOString(), sources };
    const india = BLIND_SPOT_PICKS.find((p) => p.id === "india")!;
    expect(blindSpots([s], india)).toHaveLength(1);
    expect(blindSpots([{ ...s, offLensCountries: { India: 1 } }], india)).toHaveLength(0);
  });
});
