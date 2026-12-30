// Groups articles that report the same event. Each group is built around one
// central article and holds only articles that match that article directly.
// Linking neighbour to neighbour instead lets unrelated stories chain together
// ("war" to "war" to "election"), which puts wrong sources on a story.
import { tokenize, type Candidate, type ClusterSuggestion } from "./clustering";

type Row = Candidate & { summary?: string | null };
export type Vec = Map<string, number>;

const MIN_MATCH = 0.3;
const MAX_HOURS_APART = 72;

const stem = (t: string) => (t.length > 4 ? t.replace(/(ings?|ed|es|s)$/, "") : t);
export const stripTokens = (s: string | null | undefined) => [...tokenize(s)].map(stem);

// Rare words (a name, a place) say far more about an event than common ones.
export function vectors(rows: Row[]): Map<string, Vec> {
  const raw = rows.map((r) => {
    const v: Vec = new Map();
    for (const w of stripTokens((r.summary ?? "").slice(0, 300))) v.set(w, 1);
    for (const w of stripTokens(r.title)) v.set(w, 2);
    return v;
  });
  const df = new Map<string, number>();
  for (const v of raw) for (const w of v.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  return new Map(
    rows.map((r, i) => {
      let sum = 0;
      const v: Vec = new Map();
      for (const [w, n] of raw[i]) {
        const x = n * Math.log((rows.length + 1) / df.get(w)!);
        v.set(w, x);
        sum += x * x;
      }
      const len = Math.sqrt(sum) || 1;
      for (const [w, x] of v) v.set(w, x / len);
      return [r.id, v] as const;
    }),
  );
}

export function clusterStories(rows: Row[], minMatch = MIN_MATCH): ClusterSuggestion[] {
  const vecs = vectors(rows);
  const time = rows.map((r) => new Date(r.seen_date).getTime());
  const index = new Map<string, { i: number; x: number }[]>();
  const near: { j: number; sim: number }[][] = rows.map(() => []);
  rows.forEach((r, i) => {
    const sims = new Map<number, number>();
    for (const [w, x] of vecs.get(r.id)!) {
      const list = index.get(w) ?? [];
      for (const o of list) sims.set(o.i, (sims.get(o.i) ?? 0) + x * o.x);
      list.push({ i, x });
      index.set(w, list);
    }
    for (const [j, sim] of sims) {
      if (sim < minMatch || Math.abs(time[i] - time[j]) > MAX_HOURS_APART * 36e5) continue;
      near[i].push({ j, sim });
      near[j].push({ j: i, sim });
    }
  });

  // The article most outlets agree with leads its group.
  const weight = near.map((n) => new Set(n.map((x) => rows[x.j].domain)).size + n.reduce((a, x) => a + x.sim, 0) / 100);
  const order = rows.map((_, i) => i).sort((a, b) => weight[b] - weight[a]);
  const used = new Set<number>();
  const out: ClusterSuggestion[] = [];
  for (const i of order) {
    if (used.has(i)) continue;
    const members = near[i].filter((x) => !used.has(x.j)).sort((a, b) => b.sim - a.sim).map((x) => x.j);
    if (members.length === 0) continue;
    for (const m of [i, ...members]) used.add(m);
    out.push({ key: rows[i].id, candidateIds: [i, ...members].map((m) => rows[m].id), score: members.length + 1 });
  }
  return out.sort((a, b) => b.score - a.score);
}
