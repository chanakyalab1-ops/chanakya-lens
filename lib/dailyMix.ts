// Picks a balanced day from the proposed stories: the biggest news first, then
// one topic at a time, so politics cannot fill every slot. It never invents or
// repeats a story to fill a gap, so a thin day gives a shorter list.
import type { Proposal } from "./auto-generate";

export const DAILY_FULL = 15;
export const DAILY_BRIEFS = 10;
const TOP_NEWS = 3;
const TOPICS = ["Trade & Tariffs", "Resources", "Tech & Regulation", "Security & Conflict", "Political", "Sports & Power"];

type Item = Pick<Proposal, "id" | "outlets" | "countries" | "similarTo" | "specialist">;

function takeTurns(list: Item[], topicOf: Record<string, string>, count: number): string[] {
  const queues = TOPICS.map((t) => list.filter((p) => topicOf[p.id] === t));
  const out: string[] = [];
  while (out.length < count && queues.some((q) => q.length)) for (const q of queues) if (q.length && out.length < count) out.push(q.shift()!.id);
  return out;
}

// `proposals` come ranked, most widely covered first.
export function pickDailyMix(proposals: Item[], topicOf: Record<string, string>, full = DAILY_FULL, briefs = DAILY_BRIEFS): { full: string[]; briefs: string[] } {
  const usable = proposals.filter((p) => !p.similarTo);
  const covered = usable.filter((p) => p.outlets >= 2);
  // A full story needs a subject we cover and interest beyond one country.
  const fit = covered.filter((p) => p.countries >= 2 && topicOf[p.id] !== "Other");
  const top = fit.slice(0, Math.min(TOP_NEWS, full)).map((p) => p.id);
  const fullIds = [...top, ...takeTurns(fit.filter((p) => !top.includes(p.id)), topicOf, full - top.length)];
  const left = usable.filter((p) => !fullIds.includes(p.id));
  // One outlet is enough for a brief only when it is a specialist one: those
  // stories rarely get wider coverage, and the brief pays for a search to confirm.
  const briefIds = takeTurns(left.filter((p) => (p.outlets >= 2 || p.specialist) && topicOf[p.id] !== "Other"), topicOf, briefs);
  return { full: fullIds, briefs: briefIds };
}
