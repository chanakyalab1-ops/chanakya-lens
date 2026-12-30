import { describe, expect, it } from "vitest";
import { pickDailyMix } from "./dailyMix";
import { topicOf } from "./categoryGuess";
import { RSS_FEEDS } from "./rssFeeds";

const make = (prefix: string, n: number, outlets: number) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, outlets, countries: 2 }));
const topics = (ids: string[]) => ids.reduce<Record<string, number>>((a, id) => ({ ...a, [id[0]]: (a[id[0]] ?? 0) + 1 }), {});
const NAMES: Record<string, string> = { s: "Security & Conflict", p: "Political", t: "Trade & Tariffs", r: "Resources", c: "Tech & Regulation", o: "Other" };
const map = (l: { id: string }[]) => Object.fromEntries(l.map((p) => [p.id, NAMES[p.id[0]]]));

describe("pickDailyMix", () => {
  it("shares the day between topics even when conflict is far better covered", () => {
    const l = [...make("s", 40, 20), ...make("p", 20, 10), ...make("t", 8, 3), ...make("r", 8, 3), ...make("c", 8, 2)];
    const m = pickDailyMix(l, map(l));
    expect(m.full).toHaveLength(15);
    expect(m.briefs).toHaveLength(10);
    expect(new Set([...m.full, ...m.briefs]).size).toBe(25);
    expect(m.full.slice(0, 3)).toEqual(["s0", "s1", "s2"]);
    expect(topics(m.full).s).toBeLessThanOrEqual(6);
    for (const k of ["t", "r", "c"]) expect(topics(m.full)[k]).toBeGreaterThanOrEqual(2);
  });
  it("fills from other topics when one runs out, and stays short on a thin day", () => {
    const l = [...make("s", 30, 9), ...make("t", 1, 2)];
    expect(pickDailyMix(l, map(l)).full).toHaveLength(15);
    const few = make("p", 4, 3);
    expect(pickDailyMix(few, map(few))).toEqual({ full: ["p0", "p1", "p2", "p3"], briefs: [] });
  });
  it("skips repeats, and never makes a full story from one outlet, one country or an unknown topic", () => {
    const l = [{ id: "s0", outlets: 9, countries: 5, similarTo: {} as never }, { id: "t0", outlets: 1, countries: 1, specialist: true }, { id: "s9", outlets: 1, countries: 1 }, { id: "o0", outlets: 8, countries: 4 }, { id: "p0", outlets: 2, countries: 1 }];
    expect(pickDailyMix(l, map(l))).toEqual({ full: [], briefs: ["t0", "p0"] });
  });
});

describe("topics from specialist outlets", () => {
  it("uses the outlet's subject unless the headline is about conflict", () => {
    const t = (...x: [string, string][]) => topicOf(x.map(([domain, title]) => ({ domain, title })));
    expect(t(["mining.com", "Freeport restarts Grasberg after pause"])).toBe("Resources");
    expect(t(["gcaptain.com", "Missile strike halts tanker traffic"])).toBe("Security & Conflict");
    expect(t(["bbc.com", "Parliament votes on budget"], ["mining.com", "Budget passes"])).toBe("Political");
    expect(t(["bbc.com", "Kyiv and Moscow agree swap"], ["cnn.com", "Russia and Ukraine exchange troops"], ["dw.com", "What to know"])).toBe("Security & Conflict");
  });
  it("has no feed listed twice", () => expect(new Set(RSS_FEEDS.map((f) => f.url)).size).toBe(RSS_FEEDS.length));
});
