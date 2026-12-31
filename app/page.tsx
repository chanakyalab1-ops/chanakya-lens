import type { Metadata } from "next";
import { Suspense } from "react";
import NavDrawer from "@/components/NavDrawer";
import Feed from "@/components/Feed";
import FirstVisitStrip from "@/components/FirstVisitStrip";
import WaitlistStrip from "@/components/WaitlistStrip";
import GetStartedCard from "@/components/GetStartedCard";
import Link from "next/link";
import { biggestMove } from "@/lib/marketWhy";
import LiveMarketTicker from "@/components/LiveMarketTicker";
import { BLIND_SPOT_PICKS, blindSpots } from "@/lib/blindSpots";
import { filterFreshRows } from "@/components/MarketTicker";
import { getAllStories } from "@/lib/stories";
import { recentWindow } from "@/lib/signal";
import { pickFront } from "@/lib/frontPage";
import { trendingTopics } from "@/lib/trending";
import { SYSTEMS, weeklyCounts } from "@/lib/lens";
import { getMarketRows } from "@/lib/marketData";
import { listPosts } from "@/lib/analystDesk";
// The layout's relative canonical ("./") resolves to /index on the root route,
// which is a duplicate URL. Name the homepage explicitly. A page-level
// `alternates` replaces the layout's wholesale, so the RSS link is repeated.
export const metadata: Metadata = {
  title: "Chanakya Lens | Geopolitics traced to what it means for you",
  description:
    "Daily geopolitics news and analysis. Each story traces a world event to its real-world chain of impact and shows which countries covered it, and how.",
  alternates: { canonical: "https://chanakyalens.com", types: { "application/rss+xml": "/rss.xml" } },
};

// 12 hours. Publishing, editing and unpublishing refresh the affected pages
// straight away (lib/siteRefresh.ts), so this is only a safety net.
export const revalidate = 43200;

export default async function FeedPage() {
  const [stories, marketRows, posts] = await Promise.all([getAllStories(), getMarketRows(), listPosts({ status: "published" })]);
  const analysis = [...posts].sort((a, b) => new Date(b.publishedAt ?? 0).getTime() - new Date(a.publishedAt ?? 0).getTime()).slice(0, 3).map((p) => ({ slug: p.slug, title: p.title, authorName: p.authorName }));
  const move = biggestMove(filterFreshRows(marketRows), stories);
  const front = pickFront(stories);
  const recent = recentWindow(stories);
  const trending = trendingTopics(stories);
  const lensWeek = weeklyCounts(SYSTEMS, stories);
  const blind = Object.fromEntries(BLIND_SPOT_PICKS.map((p) => [p.id, blindSpots(stories, p)]));

  // Everything that is not news sits under the front page, not above it.
  const below = (
    <>
      <FirstVisitStrip />
      <GetStartedCard />
      {process.env.MEMBERSHIP_PUBLIC !== "true" && <WaitlistStrip />}

      <LiveMarketTicker initialRows={filterFreshRows(marketRows)} />
      {move && (
        <div className="px-4 py-2 text-[0.82rem]" style={{ color: "var(--text-on-ink-dim)" }}>
          <span className="font-mono uppercase tracking-wide" style={{ color: "var(--text-on-ink)" }}>
            {move.label} {move.changePercent > 0 ? "up" : "down"} {Math.abs(move.changePercent).toFixed(1)}% today
          </span>
          {move.story ? (
            <>
              {" "}· Related coverage:{" "}
              <Link href={`/story/${move.story.slug}`} className="underline" style={{ color: "var(--brand-soft)" }}>{move.story.headline}</Link>
            </>
          ) : null}
        </div>
      )}
    </>
  );

  return (
    <>
      <NavDrawer />
      <h1 className="sr-only">Chanakya Lens: geopolitics traced to what it means for you</h1>

      <Suspense fallback={null}>
        <Feed stories={stories} front={front} below={below} todayCount={recent.stories.length} windowLabel={recent.label} trending={trending} lensWeek={lensWeek} analysis={analysis} blindSpots={blind} toolsOpen={process.env.MEMBERSHIP_PUBLIC === "true"} />
      </Suspense>
    </>
  );
}


