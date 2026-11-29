'use client';

import { useState } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';

type CheckoutOptions = Record<string, unknown>;
declare global {
  interface Window {
    Razorpay?: new (opts: CheckoutOptions) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };
  }
}

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
const BRAND = '#0E7080';

async function post<T>(url: string, body?: unknown): Promise<{ ok: boolean; status: number; json: T & { error?: string } }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  return { ok: res.ok, status: res.status, json: (await res.json().catch(() => ({}))) as T & { error?: string } };
}

export function RazorpaySubscribe({ plan, label = 'Upgrade to Lens+', wide = false }: { plan: 'monthly' | 'yearly'; label?: string; wide?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setError(null);
    setBusy(true);
    try {
      const r = await post<{ subscriptionId: string; keyId: string; email: string }>('/api/razorpay/subscribe', { plan });
      if (r.status === 401) { router.push('/account/login'); return; }
      if (!r.ok) throw new Error(r.json.error ?? 'Something went wrong.');
      if (!window.Razorpay) throw new Error('Checkout is still loading. Try again in a moment.');
      const rz = new window.Razorpay({
        key: r.json.keyId,
        subscription_id: r.json.subscriptionId,
        name: 'Chanakya Lens',
        description: 'Lens+ membership',
        prefill: { email: r.json.email },
        theme: { color: BRAND },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (resp: Record<string, string>) => {
          // Confirming right away means access starts now; the webhook is the backup.
          await post('/api/razorpay/verify', resp);
          router.push('/account?membership=success');
          router.refresh();
        },
      });
      rz.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  }

  return (
    <div>
      <Script src={SCRIPT} strategy="afterInteractive" />
      <button
        onClick={start}
        disabled={busy}
        className={`${wide ? 'w-full py-3 text-[0.95rem]' : 'px-5 py-2.5 text-sm'} rounded-sm font-semibold disabled:opacity-60 transition-opacity hover:opacity-90`}
        style={{ background: BRAND, color: '#fff' }}
      >
        {busy ? 'Opening checkout…' : label}
      </button>
      {error && <p className="text-sm mt-2" style={{ color: 'var(--developing)' }}>{error}</p>}
    </div>
  );
}

export function RazorpayCancel() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    if (!window.confirm('Cancel Lens+? You keep your membership until the end of the period you have paid for.')) return;
    setError(null);
    setBusy(true);
    const r = await post('/api/razorpay/cancel');
    if (!r.ok) {
      setError(r.json.error ?? 'Something went wrong.');
      setBusy(false);
      return;
    }
    router.refresh();
    setBusy(false);
  }

  return (
    <div>
      <button onClick={cancel} disabled={busy} className="px-4 py-2 rounded-sm border text-sm font-semibold disabled:opacity-60" style={{ borderColor: 'var(--border)' }}>
        {busy ? 'Cancelling…' : 'Cancel subscription'}
      </button>
      {error && <p className="text-sm mt-2" style={{ color: 'var(--developing)' }}>{error}</p>}
    </div>
  );
}

export function RazorpayGiftButton({ label }: { label: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  async function buy() {
    setError(null);
    setBusy(true);
    try {
      const r = await post<{ orderId: string; amount: number; currency: string; keyId: string }>('/api/razorpay/gift', { email: email.trim() });
      if (!r.ok) throw new Error(r.json.error ?? 'Something went wrong.');
      if (!window.Razorpay) throw new Error('Checkout is still loading. Try again in a moment.');
      const rz = new window.Razorpay({
        key: r.json.keyId,
        order_id: r.json.orderId,
        amount: r.json.amount,
        currency: r.json.currency,
        name: 'Chanakya Lens',
        description: 'Lens+ gift, one year',
        prefill: { email: email.trim() },
        theme: { color: BRAND },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (resp: Record<string, string>) => {
          await post('/api/razorpay/gift/verify', resp);
          router.push('/gift?thanks=1');
        },
      });
      rz.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setBusy(false);
    }
  }

  return (
    <div>
      <Script src={SCRIPT} strategy="afterInteractive" />
      <label className="block text-[0.8rem] mb-1.5" style={{ color: 'var(--text-body)' }}>Your email, where we send the gift code</label>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Your email" className="w-full rounded-sm border px-4 py-3 bg-transparent text-[0.95rem] mb-3" style={{ borderColor: 'var(--border)' }} />
      <button onClick={buy} disabled={!valid || busy} className="w-full py-3.5 text-[0.95rem] rounded-sm font-semibold disabled:opacity-60 hover:opacity-90" style={{ background: BRAND, color: '#fff' }}>
        {busy ? 'Opening checkout…' : label}
      </button>
      {error && <p className="text-sm mt-2" style={{ color: 'var(--developing)' }}>{error}</p>}
    </div>
  );
}
