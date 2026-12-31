'use client';

import { useState } from 'react';
import { findWrongSources, removeSources, restoreSources, type Suspect } from './actions';

type Removed = Parameters<typeof restoreSources>[1];

export function Cleanup() {
  const [checked, setChecked] = useState(0);
  const [more, setMore] = useState(true);
  const [found, setFound] = useState<Suspect[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function check() {
    setBusy(true);
    setNote(null);
    const r = await findWrongSources(checked).catch(() => ({ ok: false as const, error: 'No answer. Try again.' }));
    if (r.ok) {
      setChecked((n) => n + r.data.checked);
      setMore(r.data.more);
      setFound((f) => [...f, ...r.data.found]);
      if (r.data.notRun) setNote(`${r.data.notRun} of these stories could not be checked.`);
    } else setNote(r.error);
    setBusy(false);
  }

  return (
    <>
      <div className="flex flex-col gap-3 mb-5">
        {found.map((s) => (
          <Story key={s.slug} story={s} />
        ))}
      </div>
      {checked > 0 && (
        <p className="text-[0.85rem] mb-3" style={{ color: 'var(--text-body)' }}>
          {checked} stories checked, {found.length} with something to look at.
        </p>
      )}
      {note && <p className="text-[0.85rem] mb-3" style={{ color: 'var(--developing)' }}>{note}</p>}
      {more && (
        <button onClick={check} disabled={busy} className="rounded-sm px-4 py-2.5 text-[0.85rem] font-semibold disabled:opacity-50" style={{ background: 'var(--brand-soft)', color: 'var(--on-brand)' }}>
          {busy ? 'Checking…' : checked ? 'Check 15 more' : 'Check the latest 15 stories'}
        </button>
      )}
    </>
  );
}

function Story({ story }: { story: Suspect }) {
  const [ticked, setTicked] = useState(() => new Set(story.wrong.map((w) => w.url)));
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (url: string) =>
    setTicked((t) => {
      const n = new Set(t);
      if (!n.delete(url)) n.add(url);
      return n;
    });

  async function run() {
    setBusy(true);
    setError(null);
    const fail = () => ({ ok: false as const, error: 'No answer. Reload the page to see what was saved.' });
    if (removed) {
      const r = await restoreSources(story.slug, removed).catch(fail);
      if (r.ok) setRemoved(null);
      else setError(r.error);
    } else {
      const r = await removeSources(story.slug, [...ticked]).catch(fail);
      if (r.ok) setRemoved(r.data.removed);
      else setError(r.error);
    }
    setBusy(false);
  }

  return (
    <div className="rounded-sm border p-4" style={{ background: 'var(--ink-card)', borderColor: 'var(--border)' }}>
      <a href={`/story/${story.slug}`} target="_blank" rel="noreferrer" className="block text-[0.95rem] font-semibold leading-snug hover:opacity-80" style={{ color: 'var(--text-on-ink)' }}>
        {story.headline}
      </a>
      <div className="font-mono text-[0.68rem] mt-1 mb-2" style={{ color: 'var(--text-on-ink-dim)' }}>
        {story.wrong.length} of {story.total} sources look wrong
      </div>
      {story.wrong.map((w) => (
        <label key={w.url} className="flex items-start gap-2.5 py-1.5 text-[0.85rem] leading-snug" style={{ color: 'var(--text-body)' }}>
          <input type="checkbox" className="mt-1" checked={ticked.has(w.url)} disabled={busy || !!removed} onChange={() => toggle(w.url)} />
          <span className={removed && ticked.has(w.url) ? 'line-through opacity-60' : ''}>
            {w.title} <span className="font-mono text-[0.68rem]" style={{ color: 'var(--text-on-ink-dim)' }}>{w.domain}</span>
          </span>
        </label>
      ))}
      <button onClick={run} disabled={busy || (!removed && ticked.size === 0)} className="mt-2 text-[0.8rem] underline disabled:opacity-50" style={{ color: 'var(--brand-soft)' }}>
        {busy ? 'Saving…' : removed ? `Removed ${removed.length}. Undo` : `Remove ${ticked.size} ticked`}
      </button>
      {error && <span className="ml-3 text-[0.8rem]" style={{ color: 'var(--developing)' }}>{error}</span>}
    </div>
  );
}
