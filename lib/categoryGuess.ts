import { isSportsPower } from "./ingestFilters";
import { TOPIC_BY_DOMAIN } from "./rssFeeds";

export const GUESS_CATEGORIES = ["Security & Conflict", "Trade & Tariffs", "Political", "Tech & Regulation", "Resources", "Sports & Power"] as const;
export type GuessCategory = (typeof GUESS_CATEGORIES)[number] | "Other";

const RULES: [GuessCategory, RegExp][] = [
  ["Security & Conflict", /\b(war|strike[sd]?|struck|airstrikes?|houthis?|missile|drone|troops?|military|army|navy|ceasefire|attack|killed|invasion|nuclear|defen[cs]e|terror|bomb|conflict|hostage|border clash)\b/i],
  ["Resources", /\b(oil|gas|lng|crude|opec|energy|coal|lithium|copper|gold|wheat|grain|food prices?|water|fuel|power grid|rare earths?|minerals?|mining|mines?|uranium|nickel|cobalt|pipelines?|refiner(?:y|ies))\b/i],
  ["Trade & Tariffs", /\b(tariffs?|trade|export[s]?|import[s]?|sanctions?|customs|duty|duties|supply chain|shipping|freight|container ships?|wto|free trade)\b/i],
  ["Tech & Regulation", /\b(ai|chips?|semiconductors?|tech|regulat\w*|antitrust|data|cyber\w*|privacy|crypto|social media|bill|law|ban on)\b/i],
  ["Political", /\b(election|vote|parliament|president|prime minister|minister|cabinet|coalition|protest|government|opposition|court|summit|talks|diplomat\w*)\b/i],
];

// A free, rough guess of the category a proposed story will land in, from its
// headline alone. The real category is chosen when the story is written.
export function guessCategory(headline: string): GuessCategory {
  if (isSportsPower(headline)) return "Sports & Power";
  for (const [cat, re] of RULES) if (re.test(headline)) return cat;
  return "Other";
}

// The topic of a whole story: what most of its headlines suggest. A story
// carried only by specialist outlets belongs to their subject, unless it is
// about conflict.
export function topicOf(sources: { domain: string; title: string }[]): GuessCategory {
  const votes = new Map<GuessCategory, number>();
  for (const s of sources) {
    const g = guessCategory(s.title);
    if (g !== "Other") votes.set(g, (votes.get(g) ?? 0) + 1);
  }
  const guess = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Other";
  const topic = TOPIC_BY_DOMAIN.get(sources[0]?.domain ?? "");
  return topic && guess !== "Security & Conflict" && sources.every((s) => TOPIC_BY_DOMAIN.has(s.domain)) ? topic : guess;
}
