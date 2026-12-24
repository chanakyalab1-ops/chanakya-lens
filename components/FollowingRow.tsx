"use client";
import Link from "next/link";
import { useFollows } from "@/lib/useFollows";
import { getLensEntity, storiesFor } from "@/lib/lens";
import type { Story } from "@/lib/stories";

// Only appears once a reader follows something. Latest stories from the Lens pages they follow.
export default function FollowingRow({ stories }: { stories: Story[] }) {
  const { follows } = useFollows();
  const entities = follows.map(getLensEntity).filter((e): e is NonNullable<typeof e> => !!e);
  if (entities.length === 0) return null;
  const seen = new Set<string>();
  const picks = entities
    .flatMap((e) => storiesFor(e, stories).slice(0, 3).map((s) => ({ s, e })))
    .sort((a, b) => new Date(b.s.publishedAt).getTime() - new Date(a.s.publishedAt).getTime())
    .filter(({ s }) => (seen.has(s.slug) ? false : (seen.add(s.slug), true)))
    .slice(0, 4);
  return (
    <section className="mt-6" aria-labelledby="following">
      <div className="flex items-baseline justify-between mb-2.5">
        <h2 id="following" className="font-display font-bold text-xl">Following</h2>
        <span className="font-mono text-[0.6875rem] uppercase tracking-wide" style={{ color: "var(--text-on-ink-dim)" }}>
          {entities.map((e) => e.name).slice(0, 3).join(" · ")}{entities.length > 3 ? ` +${entities.length - 3}` : ""}
        </span>
      </div>
      {picks.length === 0 ? (
        <p className="text-[0.85rem]" style={{ color: "var(--text-on-ink-dim)" }}>Nothing new yet on what you follow.</p>
      ) : (
        <div>
          {picks.map(({ s, e }) => (
            <Link key={s.slug} prefetch={false} href={`/story/${s.slug}`} className="block py-2.5 border-b" style={{ borderColor: "var(--border)" }}>
              <div className="font-mono text-[0.6875rem] uppercase tracking-wide mb-1" style={{ color: "var(--brand-soft)" }}>{e.name}</div>
              <div className="font-display font-bold text-[1rem] leading-snug">{s.headline}</div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
