import { pageMeta } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import NavDrawer from "@/components/NavDrawer";
import { getAllStories } from "@/lib/stories";
import { landPath, mapDots, MAP_H, MAP_W } from "@/lib/worldMap";

export const revalidate = 43200;

export const metadata: Metadata = pageMeta("/map", "Conflict and crisis map | Chanakya Lens", "Where our stories are coming from this week. Bigger dots mean more stories; orange dots are still developing.");

export default async function MapPage() {
  const dots = mapDots(await getAllStories());
  return (
    <>
      <NavDrawer />
      <main className="max-w-6xl mx-auto px-5 pt-8 pb-16">
        <h1 className="font-display font-extrabold uppercase text-4xl leading-none" style={{ color: "var(--text-on-ink)" }}>The map</h1>
        <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed" style={{ color: "var(--text-body)" }}>
          Where our stories came from in the past 7 days. Bigger dots mean more stories. Orange dots are places with a story still developing. Tap a dot to open that page.
        </p>
        <div className="mt-6 rounded-sm border overflow-hidden" style={{ borderColor: "var(--border)", background: "var(--ink-card)" }}>
          <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label="World map of this week's stories" className="w-full h-auto block">
            <path d={landPath()} style={{ fill: "var(--border)", stroke: "var(--ink-card)", strokeWidth: 0.5 }} />
            {[...dots].reverse().map((d) => (
              <a key={d.slug} href={`/lens/${d.slug}`}>
                <title>{`${d.name}: ${d.n} ${d.n === 1 ? "story" : "stories"} this week`}</title>
                <circle cx={d.x} cy={d.y} r={Math.max(d.r, 9)} fill="transparent" />
                <circle cx={d.x} cy={d.y} r={d.r} style={{ fill: d.developing ? "var(--developing)" : "var(--brand-soft)", fillOpacity: 0.78, stroke: "var(--ink-card)", strokeWidth: 1.5 }} />
              </a>
            ))}
          </svg>
        </div>
        <h2 className="mt-8 mb-3 font-display font-bold text-lg" style={{ color: "var(--brand-soft)" }}>Most active this week</h2>
        {dots.length === 0 ? (
          <p className="text-[0.9rem]" style={{ color: "var(--text-on-ink-dim)" }}>No stories in the past week yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-x-8">
            {dots.slice(0, 12).map((d) => (
              <Link key={d.slug} href={`/lens/${d.slug}`} className="flex items-center gap-3 py-2.5 border-b hover:opacity-80" style={{ borderColor: "var(--border)" }}>
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.developing ? "var(--developing)" : "var(--brand-soft)" }} />
                <span className="flex-1 truncate font-semibold" style={{ color: "var(--text-on-ink)" }}>{d.name}</span>
                <span className="font-mono text-[0.72rem] shrink-0" style={{ color: "var(--text-on-ink-dim)" }}>{d.n} {d.n === 1 ? "story" : "stories"}</span>
              </Link>
            ))}
          </div>
        )}
        <p className="mt-6 text-[0.8rem]" style={{ color: "var(--text-on-ink-dim)" }}>
          A story counts for a country when it is about that country. Places such as the Strait of Hormuz are placed by hand. Browse every page in <Link href="/lens" className="underline">The Lens</Link>.
        </p>
      </main>
    </>
  );
}
