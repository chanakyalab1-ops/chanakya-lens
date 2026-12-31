import { describe, expect, it } from "vitest";
import { findMoreSources, toCandidate } from "./moreSources";
import { findMissedStories } from "./missedStories";

const at = "2026-12-31T05:00:00.000Z";
const art = (title: string, domain: string, lang?: string) => ({ title, domain, url: `https://${domain}/${title.length}`, summary: "", at, ...(lang ? { lang } : {}) });
const noise = Array.from({ length: 600 }, (_, i) => art(`Village${i} council approves budget${i} repairs${i}`, `n${i}.com`));
const row = (id: string, title: string, domain: string) => ({ id, title, domain, url: `https://${domain}/${id}`, summary: null, source_country: "Qatar", seen_date: at });
const countries = new Map(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].map((x, n) => [`${x}.test`, `Country${n}`]));
const titles = ["talks begin", "minister confirms", "analysts react", "factories stop", "prices jump", "union angry", "exports fall", "buyers wait", "ports idle", "banks warn"];
const event = titles.map((t, i) => art(`Chile copper mine strike halts Escondida: ${t}`, `${"abcdefghij"[i]}.test`));

describe("more sources", () => {
  const pool = [row("1", "Chile copper mine strike halts Escondida output", "aljazeera.com"), row("2", "Village1 council approves budget1 repairs1", "x.com")];
  it("adds different reports from other outlets to a thin story, once each", () => {
    const reprint = art("Chile copper mine strike halts Escondida: talks begin | B News", "j.test");
    const r = findMoreSources(pool, [...event.slice(0, 5), reprint, art("Chile copper mine strike halts Escondida again", "aljazeera.com"), art("Chile copper mine strike halts Escondida mystery", "unknown.test"), ...noise], countries, 10);
    expect(r.rows.map((x) => x.domain).sort()).toEqual(["a.test", "b.test", "c.test", "d.test", "e.test"]);
    expect(r.rows[0]).toMatchObject({ query_tag: "gdelt", seen_date: at, source_country: expect.stringContaining("Country") });
    const full = [...pool, ...r.rows.map((x, i) => ({ ...x, id: `g${i}` }))];
    expect(findMoreSources(full, [...event.slice(0, 5), ...noise], countries, 10).rows).toEqual([]);
  });
  it("never dates an article in the future", () => {
    expect(toCandidate({ ...event[0], at: "2030-01-01T00:00:00Z" }, null, Date.parse(at)).seen_date).toBe(at);
    expect(toCandidate({ ...event[0], at: "bad" }, null, Date.parse(at)).seen_date).toBe(at);
  });
});

describe("missed stories", () => {
  const seeds = [art("Chile copper mine strike halts Escondida: Reuters report", "reuters.com"), art("Chile copper mine strike halts Escondida: BBC view", "bbc.com")];
  const other = Array.from({ length: 40 }, (_, i) => art(`Senate${i} passes water${i} bill${i}`, "cnn.com")).map((a, i) => ({ ...a, url: `https://cnn.com/${i}` }));
  it("offers a widely covered story we lack, and not one we have", () => {
    const [m, ...rest] = findMissedStories([...seeds, ...other, ...event, ...noise], [], countries, 5);
    expect(rest).toEqual([]);
    expect(["reuters.com", "bbc.com"]).toContain(m.articles[0].domain);
    expect(m.outlets).toBe(12);
    const have = [["dawn.com", "Chile copper mine strike halts Escondida output"], ["ft.com", "Chile copper mine strike halts Escondida shipments"]].map(([domain, title]) => ({ domain, title }));
    expect(findMissedStories([...seeds, ...other, ...event, ...noise], have, countries, 5)).toEqual([]);
    expect(findMissedStories([...seeds, ...other, ...noise], [], countries, 5)).toEqual([]);
  });
});
