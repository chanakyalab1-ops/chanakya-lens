import Link from "next/link";
import { Suspense } from "react";
import { MARKET_SYMBOLS, fetchQuoteFor, getMarketRows } from "@/lib/marketData";
import { getVercelTraffic } from "@/lib/vercelAnalytics";
import { getOverview } from "./data";
import { supabaseServer } from "@/lib/supabase-server";
import { buildAttention } from "./attention";
import {
  AttentionBox, BatchList, BufferPanel, FeedbackPanel, Funnel, MarketSkeleton, MarketView,
  Section, SectionNav, TrafficPanel, VercelTrafficPanel, type MarketCheck,
} from "./sections";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Live-checks every ticker symbol (Twelve Data, then Yahoo -- the same path
// the cron takes), so the real reason one isn't showing is visible here.
// Sequential with a small gap: firing them all at once trips Twelve Data's
// rate limit and produces misleading 429s. It is slow, so it streams in
// behind a skeleton instead of holding up the rest of the page.
async function MarketPanel() {
  const rows = await getMarketRows();
  const bySymbol = new Map(rows.map((r) => [r.symbol, r]));
  const checks: MarketCheck[] = [];
  for (const cfg of MARKET_SYMBOLS) {
    checks.push({ symbol: cfg.symbol, label: cfg.label, cached: bySymbol.get(cfg.symbol) ?? null, live: await fetchQuoteFor(cfg) });
    await sleep(300);
  }
  return <MarketView checks={checks} />;
}

async function PaymentsPanel() {
  const db = supabaseServer();
  const [mem, ev] = await Promise.all([
    db.from("memberships").select("status").limit(2000),
    db.from("payment_events").select("at, type, outcome, note").order("at", { ascending: false }).limit(15),
  ]);
  const counts = new Map<string, number>();
  for (const r of (mem.data ?? []) as { status: string }[]) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
  const total = (mem.data ?? []).length;
  const color = (o: string) => (o === "saved" ? "#2E8B57" : o === "failed" || o === "rejected" ? "#C0392B" : "var(--text-on-ink-dim)");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 items-center">
        <span className="font-semibold" style={{ color: "var(--text-on-ink)" }}>{mem.error ? "Memberships unreadable" : `${total} memberships`}</span>
        {[...counts.entries()].map(([status, n]) => (
          <span key={status} className="font-mono text-[0.72rem] px-2.5 py-1 rounded-full border" style={{ borderColor: "var(--border)", color: "var(--text-body)" }}>{status} {n}</span>
        ))}
      </div>
      {ev.error ? (
        <p className="text-[0.85rem]" style={{ color: "var(--text-on-ink-dim)" }}>The event log is not set up yet. Run supabase/payment-events.sql in the Supabase SQL editor, then recent payment events will show here.</p>
      ) : (ev.data ?? []).length === 0 ? (
        <p className="text-[0.85rem]" style={{ color: "var(--text-on-ink-dim)" }}>No payment events yet. After a test purchase, each event Polar sends appears here with what we did with it.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[0.8rem]">
            <tbody>
              {(ev.data as { at: string; type: string; outcome: string; note: string | null }[]).map((e, i) => (
                <tr key={i} className="border-b" style={{ borderColor: "var(--border)" }}>
                  <td className="py-2 pr-3 font-mono whitespace-nowrap" style={{ color: "var(--text-on-ink-dim)" }}>{new Date(e.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="py-2 pr-3 font-mono" style={{ color: "var(--text-on-ink)" }}>{e.type}</td>
                  <td className="py-2 pr-3 font-mono uppercase" style={{ color: color(e.outcome) }}>{e.outcome}</td>
                  <td className="py-2" style={{ color: "var(--text-body)" }}>{e.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

async function VercelPanel() {
  return <VercelTrafficPanel t={await getVercelTraffic()} />;
}

async function waitlistCount(): Promise<number | null> {
  try {
    const { count, error } = await supabaseServer().from("lens_plus_waitlist").select("email", { count: "exact", head: true });
    return error ? null : count ?? 0;
  } catch {
    return null;
  }
}

export default async function AdminPage() {
  const o = await getOverview();
  const waitlist = await waitlistCount();
  const attention = buildAttention(o);

  return (
    <div className="max-w-5xl mx-auto px-4 pt-6 pb-24">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="font-display text-3xl font-extrabold" style={{ color: "var(--text-on-ink)" }}>Admin</h1>
        <Link href="/" className="font-mono text-[0.68rem] uppercase tracking-wide" style={{ color: "var(--text-on-ink-dim)" }}>← Site</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-8">
        <Link href="/review/proposals" className="col-span-2 block rounded-sm border p-4 hover:opacity-90" style={{ background: "var(--surface-strong)", borderColor: "var(--brand-soft)" }}>
          <div className="font-display font-bold text-lg" style={{ color: "var(--text-on-ink)" }}>Proposed stories</div>
          <div className="text-[0.78rem] mt-0.5" style={{ color: "var(--text-body)" }}>
            {o.buffer.settings.mode === "approve" ? "Pick stories by category, then approve what gets generated" : "Automatic mode is on. Open to pick by category and generate by hand"}
          </div>
        </Link>
        <Link href="/review" className="block rounded-sm border p-4 hover:opacity-90" style={{ background: "var(--surface-strong)", borderColor: "var(--brand-soft)" }}>
          <div className="font-display font-bold text-lg" style={{ color: "var(--text-on-ink)" }}>Review queue</div>
          <div className="text-[0.78rem] mt-0.5" style={{ color: "var(--text-body)" }}>
            {o.pipeline.inReview} draft{o.pipeline.inReview === 1 ? "" : "s"} waiting
          </div>
        </Link>
        <Link href="/review/manage" className="block rounded-sm border p-4 hover:opacity-90" style={{ background: "var(--ink-card)", borderColor: "var(--border)" }}>
          <div className="font-display font-bold text-lg" style={{ color: "var(--text-on-ink)" }}>Manage stories</div>
          <div className="text-[0.78rem] mt-0.5" style={{ color: "var(--text-body)" }}>{o.totalStories} published</div>
        </Link>
      </div>

      <div className="rounded-sm border p-4 mb-8" style={{ background: "var(--ink-card)", borderColor: "var(--border)" }}>
        <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-3" style={{ color: "var(--text-on-ink-dim)" }}>More tools</div>
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[0.88rem]">
          <Link href="/admin/monthly" className="underline" style={{ color: "var(--brand-soft)" }}>Lens Monthly (monthly report)</Link>
          <Link href="/admin/analyst-desk" className="underline" style={{ color: "var(--brand-soft)" }}>The Analyst Desk (writers and review)</Link>
          <Link href="/admin/creator-outreach" className="underline" style={{ color: "var(--brand-soft)" }}>Creator outreach (emails to creators)</Link>
          <Link href="/admin/creator-payouts" className="underline" style={{ color: "var(--brand-soft)" }}>Creator payouts (earnings and wires)</Link>
          <Link href="/admin/gifts" className="underline" style={{ color: "var(--brand-soft)" }}>Gift codes (resend, see redeemed)</Link>
          <a href="/api/admin/groups" className="underline" style={{ color: "var(--brand-soft)" }}>Group plan requests, download CSV</a>
          <a href="/api/admin/creators" className="underline" style={{ color: "var(--brand-soft)" }}>Creator applications, download CSV</a>
          <a href="/api/admin/creators?type=referrals" className="underline" style={{ color: "var(--brand-soft)" }}>Sign-ups per creator link, download CSV</a>
          <Link href="/admin/push" className="underline" style={{ color: "var(--brand-soft)" }}>Notifications</Link>
          <Link href="/review/duplicates" className="underline" style={{ color: "var(--brand-soft)" }}>Possible duplicate stories</Link>
          <Link href="/review/cleanup" className="underline" style={{ color: "var(--brand-soft)" }}>Wrong sources on live stories</Link>
          <a href="/api/admin/backup" className="underline" style={{ color: "var(--brand-soft)" }}>Full data backup, download JSON</a>
          <a href="/api/admin/waitlist" className="underline" style={{ color: "var(--brand-soft)" }}>
            Lens+ waitlist{waitlist === null ? " (run waitlist.sql)" : ` (${waitlist})`}, download CSV
          </a>
        </div>
      </div>

      <SectionNav
        links={[
          { href: "#pipeline", label: "Pipeline", badge: o.pipeline.inReview },
          { href: "#traffic", label: "Traffic" },
          { href: "#market", label: "Market" },
          { href: "#payments", label: "Payments" },
          { href: "#feedback", label: "Feedback", badge: o.feedbackCount },
        ]}
      />

      <AttentionBox items={attention} />

      <Section id="pipeline" title="Pipeline" hint="Articles in, stories out: candidates are picked up, generated, fact-checked, then wait for your review. Generation is held back when too many drafts are waiting.">
        <BufferPanel o={o} />
        <div className="mt-6">
          <Funnel o={o} />
        </div>
        <BatchList batches={o.pipeline.recentBatches} />
      </Section>

      <Section id="traffic" title="Traffic">
        <Suspense fallback={<div className="h-24 mb-8" />}>
          <VercelPanel />
        </Suspense>
        <TrafficPanel o={o} />
      </Section>

      <Section id="market" title="Market ticker" hint="Live check calls the price sources right now. If a symbol fails here, that is the exact reason it is missing from the homepage ticker.">
        <Suspense fallback={<MarketSkeleton />}>
          <MarketPanel />
        </Suspense>
      </Section>

      <Section id="payments" title="Payments" hint="Members by status, and the last payment events Polar sent with what we did with each: saved, skipped (first payment not complete), ignored (not a membership event), or failed. After a test purchase this shows whether it reached us.">
        <Suspense fallback={<div className="h-24" />}>
          <PaymentsPanel />
        </Suspense>
      </Section>

      <Section id="feedback" title="Feedback">
        <FeedbackPanel o={o} />
      </Section>
    </div>
  );
}
