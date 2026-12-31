// Picks a balanced day from the proposed stories: the biggest news first, then
// one topic at a time, so politics cannot fill every slot. It never invents or
// repeats a story to fill a gap, so a thin day gives a shorter list.
import type { Proposal } from "./auto-generate";

export const DAILY_STORIES = 15;
const TOP_NEWS = 3;
const TOPICS = ["Trade & Tariffs", "Resources", "Tech & Regulation", "Security & Conflict", "Political", "Sports & Power"];

type Item = Pick<Proposal, "id" | "outlets" | "countries" | "similarTo">;

function takeTurns(list: Item[], topicOf: Record<string, string>, count: number): string[] {
  const queues = TOPICS.map((t) => list.filter((p) => topicOf[p.id] === t));
  const out: string[] = [];
  while (out.length < count && queues.some((q) => q.length)) for (const q of queues) if (q.length && out.length < count) out.push(q.shift()!.id);
  return out;
}

// `proposals` come ranked, most widely covered first. A story needs at least two
// outlets, a subject we cover and interest beyond one country.
export function pickDailyMix(proposals: Item[], topicOf: Record<string, string>, count = DAILY_STORIES): string[] {
  const fit = proposals.filter((p) => !p.similarTo && p.outlets >= 2 && p.countries >= 2 && topicOf[p.id] !== "Other");
  const top = fit.slice(0, Math.min(TOP_NEWS, count)).map((p) => p.id);
  return [...top, ...takeTurns(fit.filter((p) => !top.includes(p.id)), topicOf, count - top.length)];
}
