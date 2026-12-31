import Link from "next/link";
import SafeImage from "@/components/SafeImage";
import { CoverageLines, RegionBar, RegionKey } from "@/components/CoverageBits";
import { coverageFinding, storyReach } from "@/lib/coverageBar";
import { isOptimizableImageUrl } from "@/lib/imageHost";
import type { FrontPage as Front } from "@/lib/frontPage";
import type { Story } from "@/lib/stories";

const NAVY = "#101830";
const TEAL_ON_NAVY = "#8FDCE8";
const DIM_ON_NAVY = "#A9B4D2";

function Kicker({ story, color = "var(--text-on-ink-dim)", live = "var(--developing)" }: { story: Story; color?: string; live?: string }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 font-mono text-[0.6875rem] uppercase tracking-wide" style={{ color }}>
      {story.category}
      {story.status === "developing" && (
        <span className="inline-flex items-center gap-1" style={{ color: live }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
          Developing
        </span>
      )}
    </span>
  );
}

function Photo({ story, sizes, className, priority }: { story: Story; sizes: string; className: string; priority?: boolean }) {
  if (!story.imageUrl) return null;
  return (
    <span className={`relative block overflow-hidden ${className}`}>
      <SafeImage src={story.imageUrl} alt="" fill sizes={sizes} priority={priority} fetchPriority={priority ? "high" : undefined} className="object-cover object-[50%_20%]" unoptimized={!isOptimizableImageUrl(story.imageUrl)} />
    </span>
  );
}

// The day's lead. On a phone the words sit under the photo; on PC they sit over
// its lower half, on a dark fade.
function Lead({ story }: { story: Story }) {
  const reach = storyReach(story);
  const f = coverageFinding(story);
  return (
    <Link href={`/story/${story.slug}`} prefetch={false} className="group relative block -mx-4 lg:mx-0 lg:min-h-[420px] lg:flex lg:flex-col lg:justify-end" style={{ background: NAVY, color: "#fff" }}>
      <Photo story={story} priority sizes="(max-width: 1023px) 100vw, 640px" className="aspect-[16/9] lg:aspect-auto lg:absolute lg:inset-0" />
      <span className="relative block px-4 pt-3.5 pb-5 lg:px-6 lg:pt-24 lg:pb-5 space-y-2 lg:bg-[linear-gradient(transparent,rgba(10,16,36,.86)_38%,rgba(10,16,36,.96))]">
        <Kicker story={story} color="#C9D4EA" live="#FFB39E" />
        <h2 className="font-display font-bold text-[1.7rem] lg:text-[2.1rem] leading-[1.1] group-hover:underline decoration-2 underline-offset-4">{story.headline}</h2>
        {f && (
          <span className="block font-display font-bold text-[1.45rem] lg:text-[1.65rem] leading-[1.1]">
            {f.count} <span style={{ color: TEAL_ON_NAVY }}>{f.point}</span>
          </span>
        )}
        {reach && !f && reach.wide && (
          <span className="block font-display font-bold text-[1.45rem] lg:text-[1.65rem] leading-[1.1]">
            {reach.outlets} outlets. <span style={{ color: TEAL_ON_NAVY }}>{reach.countries} countries.</span>
          </span>
        )}
        {reach && <RegionBar reach={reach} className="h-2" />}
        {reach && <RegionKey reach={reach} color="#DCE3F2" />}
      </span>
    </Link>
  );
}

function Signal({ stories, gapSlot, reports, moreCount, moreLabel }: { stories: Story[]; gapSlot: string | null; reports: number; moreCount?: number; moreLabel?: string }) {
  if (!stories.length) return null;
  return (
    <section aria-labelledby="todays-signal">
      <h2 id="todays-signal" className="font-display font-bold text-[1.6rem] leading-tight">Today&apos;s Signal</h2>
      <p className="text-[0.8rem] mt-0.5 mb-2.5" style={{ color: "var(--text-on-ink-dim)" }}>
        {stories.length} stories{reports > 0 ? ` · ${reports.toLocaleString("en")} reports found` : ""}
      </p>
      <ol>
        {stories.map((s, i) => {
          const gap = s.slug === gapSlot;
          return (
            <li key={s.slug} className="border-t" style={{ borderColor: "var(--border)" }}>
              <Link href={`/story/${s.slug}`} prefetch={false} className="group grid grid-cols-[30px_1fr] gap-3 py-3">
                <span aria-hidden className="h-[30px] w-[30px] grid place-items-center rounded border font-display font-bold text-[1.05rem]" style={gap ? { background: NAVY, color: "#fff", borderColor: "var(--border)" } : { background: "var(--ink-card)", color: "var(--brand-soft)", borderColor: "var(--border)" }}>{i + 1}</span>
                <span className="block min-w-0">
                  {gap ? <span className="inline-block rounded-full px-2.5 py-0.5 font-mono text-[0.6875rem] uppercase tracking-wide border" style={{ background: NAVY, color: "#fff", borderColor: "var(--border)" }}>Off-Lens</span> : <Kicker story={s} />}
                  <span className="block mt-0.5 font-display font-semibold text-[1.12rem] leading-[1.2] group-hover:underline">{s.headline}</span>
                  <CoverageLines story={s} bar={false} />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {moreCount !== undefined && moreCount > stories.length && (
        <Link href="/today" className="flex justify-between gap-3 border-t pt-3 font-mono text-[0.6875rem] uppercase tracking-wide hover:opacity-80" style={{ borderColor: "var(--border)", color: "var(--brand-soft)" }}>
          <span>{moreLabel}</span>
          <span className="shrink-0">{moreCount} stories →</span>
        </Link>
      )}
    </section>
  );
}

function OffLensPanel({ stories }: { stories: Story[] }) {
  if (!stories.length) return null;
  return (
    <section aria-labelledby="off-lens-panel" className="-mx-4 px-4 py-5 lg:mx-0 lg:p-4" style={{ background: NAVY, color: "#EEF2F6" }}>
      <h2 id="off-lens-panel" className="font-display font-bold text-[1.6rem] leading-tight">Off-Lens</h2>
      <p className="text-[0.8rem] mt-0.5 mb-3" style={{ color: DIM_ON_NAVY }}>Who is covering it, and who is not.</p>
      <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-1">
        {stories.map((s, i) => (
          <Link key={s.slug} href={`/story/${s.slug}`} prefetch={false} className="group block border" style={{ borderColor: "#34406A", background: "#18224A" }}>
            {i < 2 && <Photo story={s} sizes="(max-width: 767px) 100vw, 300px" className="h-36 lg:h-28" />}
            <span className="block p-3">
              <span className="block font-display font-semibold text-[1.12rem] leading-[1.2] group-hover:underline">{s.headline}</span>
              <CoverageLines story={s} color={TEAL_ON_NAVY} dim={DIM_ON_NAVY} />
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-3 text-[0.72rem] leading-snug" style={{ color: DIM_ON_NAVY }}>Based on the outlets we found. We do not see every outlet.</p>
      <Link href="/off-lens" className="inline-block mt-2 text-[0.85rem] font-semibold hover:underline" style={{ color: TEAL_ON_NAVY }}>See all Off-Lens stories →</Link>
    </section>
  );
}

// One line of news with a small photo.
export function StoryRow({ story }: { story: Story }) {
  return (
    <Link href={`/story/${story.slug}`} prefetch={false} className="group flex items-center gap-4 py-3.5 border-b" style={{ borderColor: "var(--border)" }}>
      <span className="block flex-1 min-w-0">
        <Kicker story={story} />
        <span className="block mt-0.5 font-display font-semibold text-[1.12rem] lg:text-[1.2rem] leading-[1.2] group-hover:underline">{story.headline}</span>
        <CoverageLines story={story} />
      </span>
      <Photo story={story} sizes="132px" className="shrink-0 w-[104px] h-[84px] lg:w-[132px] lg:h-[92px]" />
    </Link>
  );
}

// Phone order: lead, Today's Signal, Off-Lens, more stories. PC: three columns.
export default function FrontPage({ front, stories, moreCount, moreLabel }: { front: Front; stories: Story[]; moreCount?: number; moreLabel?: string }) {
  const by = new Map(stories.map((s) => [s.slug, s]));
  const pick = (slugs: string[]) => slugs.map((s) => by.get(s)).filter((s): s is Story => !!s);
  const lead = front.lead ? by.get(front.lead) : undefined;
  if (!lead) return null;
  const gaps = pick(front.gaps);
  return (
    <div className={`flex flex-col gap-6 lg:grid lg:items-start lg:gap-0 lg:pt-6 ${gaps.length ? "lg:grid-cols-[290px_minmax(0,1fr)_290px]" : "lg:grid-cols-[320px_minmax(0,1fr)]"}`}>
      <div className="order-2 lg:order-1 lg:pr-6"><Signal stories={pick(front.signal)} gapSlot={front.gapSlot} reports={front.reports} moreCount={moreCount} moreLabel={moreLabel} /></div>
      {/* contents on a phone, so Off-Lens can sit between the lead and the rest */}
      <div className="contents lg:block lg:order-2 lg:self-stretch lg:border-l lg:px-6 lg:border-r" style={{ borderColor: "var(--border)" }}>
        <div className="order-1"><Lead story={lead} /></div>
        <div className="order-4">{pick(front.more).map((s) => <StoryRow key={s.slug} story={s} />)}</div>
      </div>
      {gaps.length > 0 && <div className="order-3 lg:pl-6"><OffLensPanel stories={gaps} /></div>}
    </div>
  );
}
