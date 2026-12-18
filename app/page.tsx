import type { Metadata } from "next";
import { Suspense } from "react";
import NavDrawer from "@/components/NavDrawer";
import Feed from "@/components/Feed";
import FirstVisitStrip from "@/components/FirstVisitStrip";
import WaitlistStrip from "@/components/WaitlistStrip";
import GetStartedCard from "@/components/GetStartedCard";
import LiveMarketTicker from "@/components/LiveMarketTicker";
import WorldClocks from "@/components/WorldClocks";
import { BLIND_SPOT_PICKS, blindSpots } from "@/lib/blindSpots";
import { filterFreshRows } from "@/components/MarketTicker";
import { getAllStories } from "@/lib/stories";
import { pickTodaysSignal, recentWindow } from "@/lib/signal";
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
  const signal = pickTodaysSignal(stories);
  const recent = recentWindow(stories);
  const trending = trendingTopics(stories);
  const lensWeek = weeklyCounts(SYSTEMS, stories);
  const blind = Object.fromEntries(BLIND_SPOT_PICKS.map((p) => [p.id, blindSpots(stories, p)]));

  return (
    <>
      <NavDrawer />
      <h1 className="sr-only">Chanakya Lens: geopolitics traced to what it means for you</h1>

      <FirstVisitStrip />
      <GetStartedCard />
      {process.env.MEMBERSHIP_PUBLIC !== "true" && <WaitlistStrip />}

      <LiveMarketTicker initialRows={filterFreshRows(marketRows)} />
      <WorldClocks />

      <Suspense fallback={null}>
        <Feed stories={stories} signalSlugs={signal.map((s) => s.slug)} todayCount={recent.stories.length} windowLabel={recent.label} trending={trending} lensWeek={lensWeek} analysis={analysis} blindSpots={blind} toolsOpen={process.env.MEMBERSHIP_PUBLIC === "true"} />
      </Suspense>
    </>
  );
}


