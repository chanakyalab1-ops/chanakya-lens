'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase-browser';

// Where the "Forgot password?" email lands. The link signs the reader in for a
// moment (via /auth/callback); here they choose the new password.
export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== again) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password });
    if (error) {
      setError(/session/i.test(error.message) ? 'This link has expired. Go back to sign in and tap "Forgot password?" for a new one.' : error.message);
      setLoading(false);
      return;
    }
    router.push('/account');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-5" style={{ background: 'var(--bg)', color: 'var(--text-on-ink)' }}>
      <div className="w-full max-w-sm space-y-4">
        <form onSubmit={submit} className="p-6 rounded-sm border space-y-4" style={{ borderColor: 'var(--border)', background: 'var(--ink-card)' }}>
          <h1 className="font-display text-2xl font-bold">Choose a new password</h1>
          {error && <div className="px-3 py-2 rounded-sm border border-red-400/30 bg-red-400/10 text-red-300 text-sm">{error}</div>}
          <label className="block font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--text-on-ink-dim)' }}>
            New password
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} className="mt-1 w-full bg-white/[0.03] border rounded-sm px-3 py-2 text-sm normal-case tracking-normal" style={{ borderColor: 'var(--border)' }} />
          </label>
          <label className="block font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--text-on-ink-dim)' }}>
            Type it again
            <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required minLength={6} className="mt-1 w-full bg-white/[0.03] border rounded-sm px-3 py-2 text-sm normal-case tracking-normal" style={{ borderColor: 'var(--border)' }} />
          </label>
          <button type="submit" disabled={loading} className="w-full py-2 rounded-sm font-medium disabled:opacity-40" style={{ background: 'var(--brand-soft)', color: 'var(--on-brand)' }}>
            {loading ? 'Saving...' : 'Save new password'}
          </button>
        </form>
        <div className="text-center">
          <Link href="/account/login" className="text-xs underline" style={{ color: 'var(--text-on-ink-dim)' }}>Back to sign in</Link>
        </div>
      </div>
    </div>
  );
}
