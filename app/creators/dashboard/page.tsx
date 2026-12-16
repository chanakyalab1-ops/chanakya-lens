import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import NavDrawer from '@/components/NavDrawer';
import { getSessionUser } from '@/lib/supabase-user';
import { supabaseServer } from '@/lib/supabase-server';
import { creatorSummary } from '@/lib/creatorServer';
import { COMMISSION_RATE, MIN_PAYOUT_CENTS, dollars } from '@/lib/creatorProgram';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Creator dashboard | Chanakya Lens', robots: { index: false } };

export default async function CreatorDashboard() {
  const user = await getSessionUser();
  if (!user?.email) redirect('/account/login');

  const { data } = await supabaseServer().from('creator_accounts').select('email, ref, name').eq('email', user.email.toLowerCase()).maybeSingle();
  if (!data) {
    return (
      <>
        <NavDrawer />
        <main className="max-w-xl mx-auto px-5 pt-12 pb-20 text-center">
          <h1 className="font-display font-extrabold text-3xl mb-3">Creator dashboard</h1>
          <p className="text-[0.95rem] mb-5" style={{ color: 'var(--text-body)' }}>This account is not set up as a creator partner. If you were told it would be, sign in with the email address you gave us.</p>
          <Link href="/creators" className="underline" style={{ color: 'var(--brand-soft)' }}>About the creator program</Link>
        </main>
      </>
    );
  }

  const s = await creatorSummary(data as { email: string; ref: string; name: string });
  const link = `https://chanakyalens.com/?ref=${s.ref}`;
  const stat = (label: string, value: string, note?: string) => (
    <div className="p-4 border rounded-sm" style={{ borderColor: 'var(--border)', background: 'var(--ink-card)' }}>
      <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-1" style={{ color: 'var(--text-on-ink-dim)' }}>{label}</div>
      <div className="font-display font-extrabold text-3xl leading-none">{value}</div>
      {note && <div className="text-[0.75rem] mt-1.5" style={{ color: 'var(--text-on-ink-dim)' }}>{note}</div>}
    </div>
  );

  return (
    <>
      <NavDrawer />
      <main className="max-w-2xl mx-auto px-5 pt-10 pb-20">
        <h1 className="font-display font-extrabold text-4xl mb-1">Creator dashboard</h1>
        <p className="text-sm mb-6" style={{ color: 'var(--text-on-ink-dim)' }}>{s.name ? `${s.name} · ` : ''}{s.email}</p>

        <section className="p-4 border rounded-sm mb-6" style={{ borderColor: '#0E7080', background: 'var(--ink-card)' }}>
          <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-1.5" style={{ color: 'var(--text-on-ink-dim)' }}>Your link</div>
          <code className="block break-all text-[0.95rem] font-semibold">{link}</code>
          <p className="text-[0.78rem] mt-2" style={{ color: 'var(--text-on-ink-dim)' }}>Anyone who visits through it is remembered for 30 days. Add the link to your videos and bio, and tell your audience it is a partner link.</p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 mb-6">
          {stat('Waitlist sign-ups', String(s.waitlist))}
          {stat('Digest sign-ups', String(s.digest))}
          {stat('Paying members', String(s.members))}
          {stat('Earned so far', dollars(s.balance.earnedCents), `${Math.round(COMMISSION_RATE * 100)}% of what members pay, for their first 12 months`)}
          {stat('Paid to you', dollars(s.balance.paidCents))}
          {stat('Owed to you', dollars(s.balance.owedCents), s.balance.payable ? 'Ready to be paid in the next monthly payout' : `Paid once it reaches ${dollars(MIN_PAYOUT_CENTS)}`)}
        </section>

        <section className="mb-8">
          <h2 className="font-display font-bold uppercase tracking-wide text-lg mb-3" style={{ color: 'var(--brand-soft)' }}>Payouts</h2>
          {s.payouts.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--text-on-ink-dim)' }}>No payouts yet.</p>
          ) : (
            <div className="border rounded-sm text-[0.88rem]" style={{ borderColor: 'var(--border)' }}>
              {s.payouts.map((p, i) => (
                <div key={i} className="flex justify-between gap-3 p-3 border-t first:border-t-0" style={{ borderColor: 'var(--border)' }}>
                  <span>{new Date(p.paid_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}{p.reference ? ` · ${p.reference}` : ''}</span>
                  <b>{dollars(p.amount_cents)}</b>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="text-[0.82rem] leading-relaxed" style={{ color: 'var(--text-body)' }}>
          <h2 className="font-display font-bold uppercase tracking-wide text-lg mb-2" style={{ color: 'var(--brand-soft)' }}>How payouts work</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>You earn 20% of the subscription amount a member pays (after any discount, before tax), for each payment in their first 12 months.</li>
            <li>Refunded payments are taken back out of your earnings.</li>
            <li>We pay by wire transfer once a month, when you are owed at least {dollars(MIN_PAYOUT_CENTS)}. Email us your bank details when you reach the minimum; we never ask for them on this site.</li>
            <li>Earnings update when a payment completes. Please tell your audience about the partnership.</li>
          </ul>
        </section>
      </main>
    </>
  );
}
