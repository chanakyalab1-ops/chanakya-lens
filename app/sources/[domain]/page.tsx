import { pageMeta } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import NavDrawer from "@/components/NavDrawer";
import { CompactCard, MobileRow } from "@/components/Feed";
import { getAllStories } from "@/lib/stories";
import { outletStats, normDomain } from "@/lib/sourceStats";

export const revalidate = 43200;

const MIN = 2;
const SHOWN = 20;

export async function generateMetadata({ params }: { params: Promise<{ domain: string }> }): Promise<Metadata> {
  const { domain } = await params;
  const d = normDomain(decodeURIComponent(domain));
  const o = outletStats(await getAllStories()).find((x) => x.domain === d);
  if (!o) return {};
  return { ...pageMeta(`/sources/${d}`, `${d} | Our sources | Chanakya Lens`, `${d} is cited in ${o.stories} Chanakya Lens stories.`), robots: o.stories < MIN ? { index: false, follow: true } : undefined };
}

export default async function SourcePage({ params }: { params: Promise<{ domain: string }> }) {
  const { domain } = await params;
  const d = normDomain(decodeURIComponent(domain));
  const stories = await getAllStories();
  const o = outletStats(stories).find((x) => x.domain === d);
  if (!o) notFound();
  const bySlug = new Map(stories.map((s) => [s.slug, s]));
  const shown = o.slugs.slice(0, SHOWN).map((s) => bySlug.get(s)).filter((s): s is NonNullable<typeof s> => !!s);
  const roleRows: [string, number][] = [["Main source", o.roles.primary], ["Local view", o.roles.local], ["International view", o.roles.international], ["Background", o.roles.source]];
  const roleTotal = roleRows.reduce((n, [, c]) => n + c, 0) || 1;

  return (
    <>
      <NavDrawer />
      <main className="max-w-6xl mx-auto px-5 pt-6 pb-16">
        <Link href="/sources" className="font-mono text-[0.6875rem] uppercase tracking-wide hover:opacity-80" style={{ color: "var(--text-on-ink-dim)" }}>← Our sources</Link>
        <header className="mt-4 mb-7 max-w-2xl">
          <div className="font-mono text-[0.6875rem] uppercase tracking-wide mb-2.5" style={{ color: "var(--brand-soft)" }}>Outlet{o.country ? ` · ${o.country}` : ""}</div>
          <h1 className="font-display font-extrabold text-4xl md:text-5xl leading-none break-words" style={{ color: "var(--text-on-ink)" }}>{o.domain}</h1>
          <p className="mt-3 text-base" style={{ color: "var(--text-body)" }}>
            Cited in {o.stories} of our stories{o.soleSource > 0 ? `, and the only outlet on ${o.soleSource} of them` : ""}. These are counts of what we cited, not a score of accuracy.
          </p>
        </header>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10 lg:items-start">
          <section>
            <h2 className="font-display font-bold text-lg mb-3" style={{ color: "var(--brand-soft)" }}>Stories citing it</h2>
            <div className="md:hidden">{shown.map((s) => <MobileRow key={s.slug} story={s} />)}</div>
            <div className="hidden md:grid md:grid-cols-2 gap-2.5">{shown.map((s) => <CompactCard key={s.slug} story={s} />)}</div>
            {o.slugs.length > SHOWN && <p className="font-mono text-[0.6875rem] mt-3" style={{ color: "var(--text-on-ink-dim)" }}>Showing the latest {SHOWN} of {o.slugs.length}.</p>}
          </section>
          <aside className="mt-9 lg:mt-0 space-y-6">
            <section className="p-4 rounded-sm border" style={{ borderColor: "var(--border)", background: "var(--ink-card)" }}>
              <h2 className="font-display font-bold text-lg mb-3" style={{ color: "var(--brand-soft)" }}>How we use it</h2>
              <div className="space-y-2.5">
                {roleRows.map(([label, n]) => (
                  <div key={label} className="flex items-center gap-3">
                    <span className="font-mono text-[0.6875rem] w-28 shrink-0" style={{ color: "var(--text-body)" }}>{label}</span>
                    <div className="flex-1 rounded-full overflow-hidden h-1.5" style={{ background: "var(--border)" }}>
                      <div className="h-full rounded-full" style={{ width: `${Math.round((n / roleTotal) * 100)}%`, background: "var(--brand-soft)" }} />
                    </div>
                    <span className="font-mono text-[0.6875rem] w-6 text-right shrink-0" style={{ color: "var(--text-on-ink-dim)" }}>{n}</span>
                  </div>
                ))}
              </div>
            </section>
            {o.subjectCountries.length > 0 && (
              <section>
                <h2 className="font-mono text-[0.6875rem] uppercase tracking-widest mb-2" style={{ color: "var(--text-on-ink-dim)" }}>Mostly reports on</h2>
                <div className="flex flex-wrap gap-2">
                  {o.subjectCountries.map(([c, n]) => (
                    <span key={c} className="font-mono text-[0.72rem] px-3 py-1.5 rounded-full border" style={{ borderColor: "var(--border)", color: "var(--text-body)" }}>{c} · {n}</span>
                  ))}
                </div>
              </section>
            )}
            {o.topCategories.length > 0 && (
              <section>
                <h2 className="font-mono text-[0.6875rem] uppercase tracking-widest mb-2" style={{ color: "var(--text-on-ink-dim)" }}>Topics</h2>
                <div className="flex flex-wrap gap-2">
                  {o.topCategories.map(([c, n]) => (
                    <span key={c} className="font-mono text-[0.72rem] px-3 py-1.5 rounded-full border" style={{ borderColor: "var(--border)", color: "var(--text-body)" }}>{c} · {n}</span>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}
