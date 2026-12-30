import { describe, expect, it } from "vitest";
import { clusterStories } from "./storyClusters";

let n = 0;
const a = (title: string, seen = "2026-12-30T10:00:00Z") => ({ id: `a${n++}`, title, domain: `d${n}.com`, source_country: null, seen_date: seen, url: `https://d${n}.com/${n}` });
const noise = Array.from({ length: 40 }, (_, i) => a(`Village${i} council approves budget${i} for school${i} repairs`));
const groupOf = (rows: ReturnType<typeof a>[], id: string) => clusterStories(rows).find((g) => g.candidateIds.includes(id))?.candidateIds.sort() ?? [];

describe("clusterStories", () => {
  it("groups the same event told in different words", () => {
    const s = [a("Russia and Ukraine swap 350 prisoners of war"), a("Ukraine, Russia exchange 700 prisoners ahead of truce"), a("Kyiv says Russia-Ukraine prisoner swap has begun")];
    expect(groupOf([...s, ...noise], s[0].id)).toEqual(s.map((x) => x.id).sort());
  });
  it("does not chain unrelated stories through a shared middle one", () => {
    const x = a("Mongolia enthrones boy as Buddhist leader"), mid = a("Buddhist leader in Mongolia meets Netanyahu coalition envoy"), y = a("Netanyahu coalition collapses after budget vote");
    const g = groupOf([x, mid, y, ...noise], mid.id);
    expect(g.includes(x.id) && g.includes(y.id)).toBe(false);
  });
  it("keeps the same headline apart when it is a week later", () => {
    const x = a("Oil tanker seized near Hormuz strait"), y = a("Oil tanker seized near Hormuz strait", "2026-12-20T10:00:00Z");
    expect(groupOf([x, y, ...noise], x.id)).toEqual([]);
  });
  it("uses each article once and survives empty titles", () => {
    const rows = [...noise, a(""), { ...a("x"), title: null }];
    const ids = clusterStories(rows).flatMap((g) => g.candidateIds);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
