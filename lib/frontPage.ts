import type { Story } from "./stories";
import { coverageFinding, storyReach } from "./coverageBar";
import { jaccard, tokenize } from "./clustering";
import { pickTodaysSignal, recentWindow } from "./signal";

// Screenshots, logos and charts are nearly always PNG or SVG files; news photos
// nearly never are. One publisher's picture was a screenshot of an error page,
// and it filled the top of the home page.
export const looksLikePhoto = (url: string | undefined) => !!url && !/\.(png|svg|gif)(?=$|[?#&/])/i.test(url);

export type FrontPage = { lead: string | null; signal: string[]; gapSlot: string | null; gaps: string[]; more: string[]; reports: number };

const DAY = 864e5;
const outlets = (s: Story) => storyReach(s)?.outlets ?? 0;
const similar = (a: Story, b: Story) => jaccard(tokenize(a.headline), tokenize(b.headline)) >= 0.2;

// Chooses what fills the top of the home page. No story appears twice.
//   lead:   the most important recent story, or one with a coverage gap when there are plenty
//   signal: Today's Signal, five stories, the last one an Off-Lens gap when there is one
//   gaps:   the Off-Lens panel, from the last 7 days
//   more:   the next newest stories
export function pickFront(stories: Story[], now = Date.now()): FrontPage {
  const recent = recentWindow(stories, now).stories;
  const pool = pickTodaysSignal(stories, now, 10);
  // Off-Lens slots use the wide count only; a handful of sources is too few to lead with.
  const gapKind = new Map(stories.map((s) => [s.slug, storyReach(s)?.wide ? coverageFinding(s)?.kind : undefined]));
  const isGap = (s: Story) => !!gapKind.get(s.slug);
  const strongest = (list: Story[]) =>
    [...list].sort((a, b) => Number(gapKind.get(b.slug) === "silent") - Number(gapKind.get(a.slug) === "silent") || outlets(b) - outlets(a));

  // Real gaps are rare. The Off-Lens panel gets them first; the lead and slot 5
  // only take one when enough are left to fill it.
  const week = stories.filter((s) => isGap(s) && now - new Date(s.publishedAt).getTime() < 7 * DAY);
  const spare = week.length - 3;
  const saved = new Set(spare > 0 ? [] : week.map((s) => s.slug));
  const lead = (spare > 0 ? strongest(pool.filter((s) => isGap(s) && looksLikePhoto(s.imageUrl)))[0] : undefined) ?? pool.find((s) => looksLikePhoto(s.imageUrl) && !saved.has(s.slug)) ?? pool.find((s) => s.imageUrl) ?? pool[0] ?? stories[0] ?? null;
  const used: Story[] = lead ? [lead] : [];
  const free = (s: Story) => !used.some((u) => u.slug === s.slug);
  const fresh = (s: Story) => free(s) && !used.some((u) => similar(u, s));

  const shown = new Set(spare < 2 ? strongest(week).filter(free).slice(0, 3).map((s) => s.slug) : []);
  const four = pickTodaysSignal(stories.filter((s) => fresh(s) && !shown.has(s.slug)), now, 4);
  used.push(...four);
  const gapSlot = spare < 2 ? null : strongest(recent.filter((s) => isGap(s) && fresh(s)))[0] ?? null;
  const fifth = gapSlot ?? pickTodaysSignal(stories.filter((s) => free(s) && !shown.has(s.slug)), now, 1)[0] ?? null;
  if (fifth) used.push(fifth);
  const signal = [...four, ...(fifth ? [fifth] : [])];

  const gaps: Story[] = [];
  for (const s of strongest(week)) {
    if (gaps.length === 3) break;
    if (!free(s)) continue;
    gaps.push(s);
    used.push(s);
  }
  const more = [...stories].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()).filter((s) => free(s) && s.impactNodes?.length).slice(0, 5);
  return {
    lead: lead?.slug ?? null,
    signal: signal.map((s) => s.slug),
    gapSlot: gapSlot?.slug ?? null,
    gaps: gaps.map((s) => s.slug),
    more: more.map((s) => s.slug),
    reports: signal.reduce((n, s) => n + outlets(s), 0),
  };
}
