export type TimelineStory = { slug: string; headline: string; publishedAt: string };
export type TimelineMonth = { label: string; items: { slug: string; headline: string; day: string }[] };

// Stories grouped by month, newest first, for the Lens pages. Stories with an unreadable date are left out.
export function timelineMonths(stories: TimelineStory[], max = 60): TimelineMonth[] {
  const dated = stories
    .map((s) => ({ s, t: new Date(s.publishedAt) }))
    .filter((x) => !Number.isNaN(x.t.getTime()))
    .sort((a, b) => b.t.getTime() - a.t.getTime())
    .slice(0, max);
  const months: TimelineMonth[] = [];
  for (const { s, t } of dated) {
    const label = t.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    let m = months[months.length - 1];
    if (!m || m.label !== label) months.push((m = { label, items: [] }));
    m.items.push({ slug: s.slug, headline: s.headline, day: t.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }) });
  }
  return months;
}
