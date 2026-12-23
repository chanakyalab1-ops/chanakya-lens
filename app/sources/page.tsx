import { pageMeta } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import NavDrawer from "@/components/NavDrawer";
import { getAllStories } from "@/lib/stories";
import { outletStats } from "@/lib/sourceStats";

export const revalidate = 43200;

export const metadata: Metadata = pageMeta("/sources", "Our sources | Chanakya Lens", "Which outlets we cite, from which countries, and how often. Coverage counts from our own stories.");

const MIN = 2;

export default async function SourcesPage() {
  const stats = outletStats(await getAllStories()).filter((o) => o.stories >= MIN);
  const countries = new Set(stats.map((o) => o.country).filter(Boolean)).size;
  return (
    <>
      <NavDrawer />
      <main className="max-w-4xl mx-auto px-5 pt-8 pb-16">
        <h1 className="font-display font-extrabold uppercase text-4xl leading-none" style={{ color: "var(--text-on-ink)" }}>Our sources</h1>
        <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed" style={{ color: "var(--text-body)" }}>
          {stats.length} outlets from {countries} countries, cited in two or more of our stories. These are counts of what we have cited, not a score of accuracy. How we judge a story is on <Link href="/how-we-rate" className="underline">How we rate this</Link>.
        </p>
        <div className="mt-6 divide-y" style={{ borderColor: "var(--border)" }}>
          {stats.map((o) => (
            <Link key={o.domain} href={`/sources/${o.domain}`} className="flex items-center gap-3 py-3 hover:opacity-80" style={{ borderColor: "var(--border)" }}>
              <span className="flex-1 min-w-0 truncate font-semibold" style={{ color: "var(--text-on-ink)" }}>{o.domain}</span>
              <span className="font-mono text-[0.72rem] shrink-0" style={{ color: "var(--text-on-ink-dim)" }}>{o.country ?? "Country unknown"}</span>
              <span className="font-mono text-[0.72rem] w-20 text-right shrink-0" style={{ color: "var(--brand-soft)" }}>{o.stories} stories</span>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
