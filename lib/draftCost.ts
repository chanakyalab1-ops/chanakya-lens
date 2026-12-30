import type { DraftUsage } from "./anthropic-server";

// What one live (not batched) Haiku 5.5 draft costs in US dollars. Prices per
// million tokens from Anthropic's pricing page, December 2026, for prompts up
// to 100,000 tokens; web search is $10 per 1,000. Batches pay half for tokens.
export function haikuCost(u: DraftUsage): number {
  const tokens = u.inputTokens * 0.1 + u.cacheWriteTokens * 0.125 + u.cacheReadTokens * 0.01 + u.outputTokens * 0.5;
  return tokens / 1_000_000 + u.searches * 0.01;
}
