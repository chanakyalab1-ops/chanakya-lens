import Link from "next/link";

// The end of the home feed: a clear place to stop, and three good next steps.
export default function CaughtUp({ windowLabel }: { windowLabel?: string }) {
  return (
    <section aria-label="You are caught up" className="mt-8 rounded-sm border p-5 md:p-6 text-center" style={{ borderColor: "var(--brand-soft)", background: "var(--surface-strong)" }}>
      <div className="mx-auto mb-3 h-10 w-10 rounded-full flex items-center justify-center" style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }} aria-hidden>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="5 12.5 10 17.5 19 7.5" /></svg>
      </div>
      <h2 className="font-display font-extrabold text-xl md:text-2xl mb-1.5">You&apos;re caught up.</h2>
      <p className="text-[0.9rem] leading-relaxed max-w-md mx-auto mb-4" style={{ color: "var(--text-body)" }}>
        That is everything we have published{windowLabel ? ` from the ${windowLabel}` : " for now"}. New stories land through the day, so there is nothing more to scroll.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/digest" className="rounded-full px-4 py-2 text-sm font-semibold" style={{ background: "var(--brand-soft)", color: "var(--on-brand)" }}>Get tomorrow&apos;s digest</Link>
        <Link href="/regions" className="rounded-full border px-4 py-2 text-sm" style={{ borderColor: "var(--border)", color: "var(--text-body)" }}>Browse by region</Link>
        <Link href="/off-lens" className="rounded-full border px-4 py-2 text-sm" style={{ borderColor: "var(--border)", color: "var(--text-body)" }}>See who is covering what</Link>
      </div>
    </section>
  );
}
