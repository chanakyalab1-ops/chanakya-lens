'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { askLens, type AskResult } from './actions';

const VERDICT_COLOR: Record<string, string> = { SUPPORTED: '#2E8B57', CONTRADICTED: '#C0392B', PARTLY: '#C97B4A', 'NOT COVERED': '#8A8F98' };

export function AskForm({ limit }: { limit: number }) {
  const [q, setQ] = useState('');
  const [result, setResult] = useState<AskResult | null>(null);
  const [mode, setMode] = useState<'ask' | 'check'>('ask');
  const [pending, start] = useTransition();
  const check = mode === 'check';

  return (
    <div>
      <div role="tablist" className="flex gap-2 mb-4">
        {(['ask', 'check'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => { setMode(m); setResult(null); }}
            className="px-3.5 py-1.5 text-sm rounded-sm border"
            style={mode === m ? { background: '#0E7080', color: '#fff', borderColor: '#0E7080' } : { borderColor: 'var(--border)' }}
          >
            {m === 'ask' ? 'Ask a question' : 'Check a claim'}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => setResult(await askLens(q, mode)));
        }}
        className="flex flex-col gap-3 mb-6"
      >
        <textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          rows={3}
          maxLength={300}
          placeholder={check ? 'Paste a claim, e.g. India has banned all Russian oil imports.' : 'e.g. How does the Hormuz disruption affect oil prices?'}
          className="w-full rounded-sm border p-3 text-[0.95rem] bg-transparent"
          style={{ borderColor: 'var(--border)' }}
        />
        <div className="flex items-center gap-3">
          <button disabled={pending || q.trim().length < 8} className="px-5 py-2.5 text-sm font-semibold text-white rounded-sm disabled:opacity-50" style={{ background: '#0E7080' }}>
            {pending ? 'Reading the stories…' : check ? 'Check' : 'Ask'}
          </button>
          <span className="font-mono text-[0.6875rem] uppercase tracking-wide" style={{ color: 'var(--text-on-ink-dim)' }}>
            {result?.ok && result.left >= 0 ? `${result.left} left today` : `${limit} a day`}
          </span>
        </div>
      </form>
      {result && !result.ok && <p className="text-sm" style={{ color: 'var(--developing)' }}>{result.error}</p>}
      {result?.ok && (
        <div className="rounded-sm border p-5" style={{ borderColor: 'var(--border)', background: 'var(--ink-card)' }}>
          {result.verdict && (
            <div className="inline-block font-mono text-[0.75rem] uppercase tracking-widest px-2.5 py-1 mb-3 rounded-sm border" style={{ borderColor: VERDICT_COLOR[result.verdict], color: VERDICT_COLOR[result.verdict] }}>
              {result.verdict === 'NOT COVERED' ? 'Not covered by us' : result.verdict === 'PARTLY' ? 'Partly supported' : result.verdict === 'SUPPORTED' ? 'Supported by our stories' : 'Contradicted by our stories'}
            </div>
          )}
          <p className="text-[0.98rem] leading-relaxed whitespace-pre-line">{result.answer}</p>
          {result.sources.length > 0 && (
            <div className="mt-4 pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
              <div className="font-mono text-[0.6875rem] uppercase tracking-widest mb-2" style={{ color: 'var(--text-on-ink-dim)' }}>From these stories</div>
              <ul className="space-y-1.5">
                {result.sources.map((s) => (
                  <li key={s.slug}><Link href={`/story/${s.slug}`} className="underline text-[0.88rem]">{s.headline}</Link></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
