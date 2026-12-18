import { pickRelevant, type AskStory } from "./ask";

// Words that tie a market to the stories that most plausibly explain its moves.
const KEYWORDS: Record<string, string> = {
  BRENT: "oil crude brent opec hormuz tanker petroleum energy sanctions",
  GOLD: "gold safe haven inflation dollar central bank",
  "USD/INR": "rupee inflation dollar rbi currency",
  COPPER: "copper china demand mining manufacturing",
  SILVER: "silver industrial metals solar",
};
export const MOVE_THRESHOLD = 1.5; // percent in a day
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

export type WhyStory = AskStory & { publishedAt: string };
export type MarketMove = { label: string; changePercent: number; story: { slug: string; headline: string } | null };

// The biggest mover (at least MOVE_THRESHOLD) and our most relevant story from the last three days.
// The story is "related coverage", never presented as the cause.
export function biggestMove(
  rows: { label: string; change_percent: number | null }[],
  stories: WhyStory[],
  now = Date.now(),
): MarketMove | null {
  const top = rows
    .filter((r) => r.change_percent != null && Number.isFinite(r.change_percent) && Math.abs(r.change_percent) >= MOVE_THRESHOLD)
    .sort((a, b) => Math.abs(b.change_percent!) - Math.abs(a.change_percent!))[0];
  if (!top) return null;
  const recent = stories.filter((s) => now - new Date(s.publishedAt).getTime() <= MAX_AGE_MS);
  const story = pickRelevant(KEYWORDS[top.label] ?? top.label, recent, 1)[0];
  return { label: top.label, changePercent: top.change_percent!, story: story ? { slug: story.slug, headline: story.headline } : null };
}
