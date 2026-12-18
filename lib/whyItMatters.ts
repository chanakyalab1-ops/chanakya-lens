import type { Story } from "./stories";

const RANK = { direct: 0, likely: 1, possible: 2 } as const;

// One plain line on why a story matters, taken from the story's own most certain impact.
// Nothing is invented: a story with no impact analysis gets no line.
export function whyItMatters(story: Pick<Story, "impactNodes">, max = 110): string | null {
  const nodes = story.impactNodes;
  if (!nodes || nodes.length === 0) return null;
  const best = [...nodes].sort((a, b) => RANK[a.confidence] - RANK[b.confidence])[0];
  const text = (best.mechanism ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/[,;:\s]+$/, "") + "…";
}
