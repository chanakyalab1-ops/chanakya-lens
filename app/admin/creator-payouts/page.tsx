import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase-server';
import { creatorSummary } from '@/lib/creatorServer';
import { dollars } from '@/lib/creatorProgram';
import { PayoutBoard, type PayoutRow } from './PayoutBoard';

export const dynamic = 'force-dynamic';

export default async function CreatorPayoutsPage() {
  const { data, error } = await supabaseServer().from('creator_accounts').select('email, ref, name').order('created_at');
  const summaries = await Promise.all(((data ?? []) as { email: string; ref: string; name: string }[]).map(creatorSummary));
  const rows: PayoutRow[] = summaries.map((s) => ({
    ref: s.ref, name: s.name, email: s.email, waitlist: s.waitlist, members: s.members,
    earned: dollars(s.balance.earnedCents), paid: dollars(s.balance.paidCents), owed: dollars(s.balance.owedCents),
    owedCents: s.balance.owedCents, payable: s.balance.payable,
  }));
  return (
    <div className="max-w-3xl mx-auto px-4 pt-6 pb-24">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="font-display text-3xl font-extrabold" style={{ color: 'var(--text-on-ink)' }}>Creator payouts</h1>
        <Link href="/admin" className="font-mono text-[0.68rem] uppercase tracking-wide" style={{ color: 'var(--text-on-ink-dim)' }}>← Admin</Link>
      </div>
      <p className="text-[0.85rem] mb-6" style={{ color: 'var(--text-body)' }}>
        Creators earn 20% of the subscription amount for each payment in a member&apos;s first 12 months. Pay owed balances by wire once a month (minimum $25), then press &ldquo;I sent this wire&rdquo; so the balance drops. Nothing here sends money.
      </p>
      {error ? <p className="text-sm" style={{ color: 'var(--developing)' }}>Could not read creators. Has supabase/creator-program.sql been run?</p> : <PayoutBoard rows={rows} />}
    </div>
  );
}
