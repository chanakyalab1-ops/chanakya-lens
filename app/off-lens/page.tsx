import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import Image from "next/image";
import NavDrawer from "@/components/NavDrawer";
import { getAllStories } from "@/lib/stories";
import { coverageFinding, storyReach } from "@/lib/coverageBar";
import { CoverageLines } from "@/components/CoverageBits";
// 12 hours. Publishing, editing and unpublishing refresh the affected pages
// straight away (lib/siteRefresh.ts), so this is only a safety net.
export const revalidate = 43200;
export const metadata: Metadata = pageMeta("/off-lens", "Off-Lens: How Different Countries Cover the Same News", "Compare how outlets in different countries reported the same event: who covered it, where coverage agrees, and where the framing splits.");

export default async function OffLensPage() {
  const allStories = await getAllStories();
  // Stories with a written Off-Lens note, and those whose wide count shows a gap.
  const offLensStories = allStories.filter((s) => s.offLens || (storyReach(s)?.wide && coverageFinding(s)));
  return (
    <>
      <NavDrawer />
      <article className="max-w-6xl mx-auto px-5 pt-7 pb-16">
        <div className="max-w-2xl">
          <div className="font-mono text-[0.6875rem] uppercase tracking-wide mb-3.5" style={{ color: "var(--brand-soft)" }}>
            Methodology
          </div>
          <h1 className="mb-5">
            <span className="sr-only">Off-Lens</span>
            <Image src="/offlens-logo.svg" alt="Off-Lens" width={492} height={90} unoptimized priority className="logo-for-light h-auto w-full max-w-[380px]" />
            <Image src="/offlens-logo-dark.svg" alt="Off-Lens" width={492} height={90} unoptimized priority className="logo-for-dark h-auto w-full max-w-[380px]" />
          </h1>
          <p className="text-base mb-8" style={{ color: "var(--text-body)" }}>
            Every story is reported from somewhere. Off-Lens is where we make that visible -- who&apos;s actually covering an event, from where, and where the framing splits depending on whose interest is at stake.
          </p>
          <section className="mb-6">
            <h2 className="font-display font-bold text-lg mb-2" style={{ color: "var(--brand-soft)" }}>
              We rate the coverage, not the event
            </h2>
            <p className="text-[0.9rem] leading-relaxed" style={{ color: "var(--text-body)" }}>
              Off-Lens isn&apos;t about whether a story is true. It&apos;s about whose vantage point it was reported from -- which countries have real coverage, which are conspicuously quiet, and where the same facts get told as a different story depending on who&apos;s telling it.
            </p>
          </section>
          <section className="mb-9">
            <h2 className="font-display font-bold text-lg mb-2" style={{ color: "var(--brand-soft)" }}>
              Not a political bias score
            </h2>
            <p className="text-[0.9rem] leading-relaxed" style={{ color: "var(--text-body)" }}>
              Off-Lens has nothing to do with left versus right. A story can be reported accurately by every outlet involved and still be Off-Lens, if it&apos;s only being told from one country&apos;s vantage point. The axis here is geography and national interest, not partisanship.
            </p>
          </section>
        </div>

        <section>
          <h2 className="font-display font-bold text-lg mb-4" style={{ color: "var(--brand-soft)" }}>
            Stories with a coverage or framing gap
            <span className="ml-2 font-mono text-[0.6875rem] font-normal" style={{ color: "var(--text-on-ink-dim)" }}>
              {offLensStories.length}
            </span>
          </h2>
          {offLensStories.length === 0 && (
            <p className="text-[0.88rem]" style={{ color: "var(--text-on-ink-dim)" }}>
              Nothing qualifies right now -- we only flag a story here when the coverage itself reveals a real gap.
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {offLensStories.map((story) => (
              <Link
                key={story.slug}
                href={`/story/${story.slug}`}
                className="block rounded-sm border p-4 hover:opacity-90"
                style={{ background: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div className="font-mono text-[0.6875rem] uppercase tracking-wide mb-2" style={{ color: "var(--brand-soft)" }}>
                  {story.category}
                </div>
                <h3 className="font-display font-bold text-base leading-tight">{story.headline}</h3>
                <div className="mb-3"><CoverageLines story={story} /></div>
                {story.offLens && <p
                  className="text-[0.8rem] leading-relaxed mb-3"
                  style={{
                    color: "var(--text-body)",
                    display: "-webkit-box",
                    WebkitLineClamp: 4,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {story.offLens}
                </p>}
                <div className="font-mono text-[0.6875rem] uppercase tracking-wide" style={{ color: "var(--brand-soft)" }}>
                  Read full analysis →
                </div>
              </Link>
            ))}
          </div>
        </section>

        <div className="mt-9">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-wide hover:opacity-80"
            style={{ color: "var(--text-on-ink-dim)" }}
          >
            Back to feed
          </Link>
        </div>
      </article>
    </>
  );
}

