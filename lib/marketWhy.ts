import { tokenize } from "./clustering";

// A story only counts as related when its headline or intro names the market itself.
// Looser matching (China, demand, manufacturing) linked copper to a story about Chinese cars.
const CORE: Record<string, string[]> = {
  BRENT: ["oil", "crude", "brent", "opec", "hormuz", "tanker", "tankers", "petroleum", "refiners", "refinery"],
  GOLD: ["gold"],
  "USD/INR": ["rupee", "rupees"],
  COPPER: ["copper"],
  SILVER: ["silver"],
};
export const MOVE_THRESHOLD = 1.5; // percent in a day
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

export type WhyStory = { slug: string; headline: string; dek?: string; publishedAt: string };
export type MarketMove = { label: string; changePercent: number; story: { slug: string; headline: string } | null };

// The biggest mover (at least MOVE_THRESHOLD) and, if there is one, our most recent story from the last
// three days that names that market. The story is "related coverage", never presented as the cause.
export function biggestMove(
  rows: { label: string; change_percent: number | null }[],
  stories: WhyStory[],
  now = Date.now(),
): MarketMove | null {
  const top = rows
    .filter((r) => r.change_percent != null && Number.isFinite(r.change_percent) && Math.abs(r.change_percent) >= MOVE_THRESHOLD)
    .sort((a, b) => Math.abs(b.change_percent!) - Math.abs(a.change_percent!))[0];
  if (!top) return null;
  const core = CORE[top.label] ?? [];
  let best: { s: WhyStory; hits: number; t: number } | null = null;
  for (const s of stories) {
    const t = new Date(s.publishedAt).getTime();
    if (!Number.isFinite(t) || now - t > MAX_AGE_MS) continue;
    const words = tokenize(`${s.headline} ${s.dek ?? ""}`);
    const hits = core.filter((w) => words.has(w)).length;
    if (hits === 0) continue;
    if (!best || hits > best.hits || (hits === best.hits && t > best.t)) best = { s, hits, t };
  }
  return { label: top.label, changePercent: top.change_percent!, story: best ? { slug: best.s.slug, headline: best.s.headline } : null };
}
