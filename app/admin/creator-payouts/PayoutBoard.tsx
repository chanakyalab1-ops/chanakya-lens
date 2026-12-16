'use client';

import { useState, useTransition } from 'react';
import { addCreatorAccount, recordPayout } from './actions';

export type PayoutRow = { ref: string; name: string; email: string; waitlist: number; members: number; earned: string; paid: string; owed: string; owedCents: number; payable: boolean };

export function PayoutBoard({ rows }: { rows: PayoutRow[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ email: '', ref: '', name: '' });
  const [pay, setPay] = useState<Record<string, { dollars: string; reference: string }>>({});
  const input = 'rounded-sm border px-3 py-2 bg-transparent text-sm';

  const run = (f: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await f();
      setMsg(r.ok ? 'Saved.' : r.error ?? 'Something went wrong.');
      if (r.ok) after?.();
    });

  return (
    <div className="space-y-8">
      <section>
        <h2 className="font-display font-bold text-xl mb-2">Add a creator</h2>
        <div className="flex flex-wrap gap-2">
          <input className={input} style={{ borderColor: 'var(--border)' }} placeholder="Their sign-in email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className={input} style={{ borderColor: 'var(--border)' }} placeholder="Link name (e.g. rahul)" value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} />
          <input className={input} style={{ borderColor: 'var(--border)' }} placeholder="Their name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <button disabled={pending} className="px-4 py-2 rounded-sm text-sm font-semibold disabled:opacity-60" style={{ background: '#0E7080', color: '#fff' }} onClick={() => run(() => addCreatorAccount(form), () => setForm({ email: '', ref: '', name: '' }))}>Add</button>
        </div>
        <p className="text-[0.75rem] mt-2" style={{ color: 'var(--text-on-ink-dim)' }}>Their link is chanakyalens.com/?ref=linkname. They sign in with this email to see /creators/dashboard.</p>
      </section>

      {msg && <p className="text-sm" role="status">{msg}</p>}

      <section>
        <h2 className="font-display font-bold text-xl mb-2">Creators</h2>
        {rows.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-on-ink-dim)' }}>No creators yet.</p> : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.ref} className="p-4 border rounded-sm" style={{ borderColor: r.payable ? '#0E7080' : 'var(--border)', background: 'var(--ink-card)' }}>
                <div className="flex flex-wrap justify-between gap-2">
                  <div><b>{r.name || r.ref}</b> <span className="text-sm" style={{ color: 'var(--text-on-ink-dim)' }}>· {r.email} · ?ref={r.ref}</span></div>
                  <div className="text-sm">{r.waitlist} waitlist · {r.members} paying</div>
                </div>
                <div className="text-sm mt-1">Earned {r.earned} · Paid {r.paid} · <b>Owed {r.owed}</b> {r.payable ? '(payable)' : '(below $25 minimum)'}</div>
                {r.owedCents > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    <input className={input} style={{ borderColor: 'var(--border)', width: '7rem' }} placeholder="Dollars" value={pay[r.ref]?.dollars ?? ''} onChange={(e) => setPay({ ...pay, [r.ref]: { dollars: e.target.value, reference: pay[r.ref]?.reference ?? '' } })} />
                    <input className={input} style={{ borderColor: 'var(--border)' }} placeholder="Wire reference" value={pay[r.ref]?.reference ?? ''} onChange={(e) => setPay({ ...pay, [r.ref]: { dollars: pay[r.ref]?.dollars ?? '', reference: e.target.value } })} />
                    <button disabled={pending} className="px-3 py-2 rounded-sm border text-sm font-semibold disabled:opacity-60" style={{ borderColor: 'var(--border)' }} onClick={() => run(() => recordPayout({ ref: r.ref, ...(pay[r.ref] ?? { dollars: '', reference: '' }) }), () => setPay({ ...pay, [r.ref]: { dollars: '', reference: '' } }))}>I sent this wire</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
