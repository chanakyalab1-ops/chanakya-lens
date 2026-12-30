'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Proposal } from '@/lib/auto-generate';
import { timeAgo } from '../../admin/time';
import { approveProposals, skipProposals } from '../proposalActions';
import { GUESS_CATEGORIES } from '@/lib/categoryGuess';
import { DAILY_BRIEFS, DAILY_FULL, pickDailyMix } from '@/lib/dailyMix';

const REPEAT_LABEL: Record<string, string> = {
  published: 'a published story',
  in_review: 'a draft in review',
  generating: 'a story being generated',
  proposed: 'a proposal above',
};

const ORDER: string[] = [...GUESS_CATEGORIES, 'Other'];

export function ProposalList({ proposals, categories, weekly, briefsOn }: { proposals: Proposal[]; categories: Record<string, string>; weekly: Record<string, number>; briefsOn: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Ticked stories to write as a short brief instead of a full story.
  const [briefs, setBriefs] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('All');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const chosen = proposals.filter((p) => selected.has(p.id));
  const briefCount = chosen.filter((p) => briefs.has(p.id)).length;
  const fullCount = chosen.length - briefCount;
  const tooMany = fullCount > DAILY_FULL || chosen.length > DAILY_FULL + DAILY_BRIEFS;
  const countBy = (c: string) => proposals.filter((p) => categories[p.id] === c).length;
  const visible = filter === 'All' ? proposals : proposals.filter((p) => categories[p.id] === filter);

  function dailyMix() {
    const mix = pickDailyMix(proposals, categories, DAILY_FULL, briefsOn ? DAILY_BRIEFS : 0);
    setSelected(new Set([...mix.full, ...mix.briefs]));
    setBriefs(new Set(mix.briefs));
    const short = mix.full.length < DAILY_FULL || (briefsOn && mix.briefs.length < DAILY_BRIEFS);
    setMessage(short ? { ok: true, text: `Only ${mix.full.length} full ${mix.full.length === 1 ? 'story' : 'stories'} and ${mix.briefs.length} briefs are well enough covered right now.` } : null);
  }

  function toggleBrief(id: string) {
    setBriefs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // The best three in each category, or the best three in the open one.
  function topThree() {
    const take = (list: Proposal[]) => list.slice(0, 3).map((p) => p.id);
    const ids = filter === 'All' ? ORDER.filter((c) => c !== 'Other').flatMap((c) => take(proposals.filter((p) => categories[p.id] === c))) : take(visible);
    setSelected((prev) => new Set([...prev, ...ids]));
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function run(kind: 'approve' | 'skip') {
    if (chosen.length === 0) return;
    setMessage(null);
    startTransition(async () => {
      if (kind === 'approve') {
        const res = await approveProposals(chosen.map((p) => p.candidateIds), chosen.map((p) => briefs.has(p.id)));
        if (res.ok) {
          setMessage({ ok: true, text: `Generating ${res.data.groupCount} ${res.data.groupCount === 1 ? 'story' : 'stories'}. Drafts show up in your review queue in 30 to 60 minutes.` });
          setSelected(new Set());
          setBriefs(new Set());
          router.refresh();
        } else {
          setMessage({ ok: false, text: res.error });
        }
      } else {
        const res = await skipProposals(chosen.flatMap((p) => p.candidateIds));
        if (res.ok) {
          setMessage({ ok: true, text: `Skipped ${chosen.length} ${chosen.length === 1 ? 'story' : 'stories'}.` });
          setSelected(new Set());
          setBriefs(new Set());
          router.refresh();
        } else {
          setMessage({ ok: false, text: res.error });
        }
      }
    });
  }

  if (proposals.length === 0) {
    return (
      <div className="rounded-sm border p-5 text-[0.9rem]" style={{ background: 'var(--ink-card)', borderColor: 'var(--border)', color: 'var(--text-body)' }}>
        Nothing to propose right now. New articles arrive every 4 hours.
        {message && <div className="mt-3" style={{ color: message.ok ? 'var(--possible)' : 'var(--developing)' }}>{message.text}</div>}
      </div>
    );
  }

  return (
    <>
      {/* Actions stay at the top: the bottom of the screen already carries the tab bar and the signup bar. */}
      <div
        className="sticky top-0 z-20 -mx-4 px-4 py-3 mb-4 border-b backdrop-blur flex items-center gap-2 flex-wrap"
        style={{ background: 'var(--overlay)', borderColor: 'var(--border)' }}
      >
        <span className="font-mono text-[0.72rem] mr-auto" style={{ color: 'var(--text-on-ink)' }}>
          {briefsOn ? `${fullCount} full · ${briefCount} brief` : `${chosen.length} selected`}
          {tooMany ? ` (max ${DAILY_FULL} full)` : ''}
        </span>
        <button
          type="button"
          onClick={dailyMix}
          className="font-mono text-[0.68rem] uppercase tracking-wide px-3 py-2 rounded-sm border"
          style={{ borderColor: 'var(--brand-soft)', color: 'var(--text-on-ink)' }}
        >
          {briefsOn ? `Today's mix ${DAILY_FULL} + ${DAILY_BRIEFS}` : `Today's mix ${DAILY_FULL}`}
        </button>
        <button
          type="button"
          onClick={() => setSelected(new Set(proposals.slice(0, 5).map((p) => p.id)))}
          className="font-mono text-[0.68rem] uppercase tracking-wide px-3 py-2 rounded-sm border"
          style={{ borderColor: 'var(--border)', color: 'var(--text-on-ink)' }}
        >
          Top 5
        </button>
        <button
          type="button"
          onClick={topThree}
          className="font-mono text-[0.68rem] uppercase tracking-wide px-3 py-2 rounded-sm border"
          style={{ borderColor: 'var(--border)', color: 'var(--text-on-ink)' }}
        >
          {filter === 'All' ? 'Top 3 each' : `Top 3 ${filter}`}
        </button>
        <button
          type="button"
          disabled={chosen.length === 0 || pending}
          onClick={() => run('skip')}
          className="font-mono text-[0.68rem] uppercase tracking-wide px-3 py-2 rounded-sm border disabled:opacity-40"
          style={{ borderColor: 'var(--border)', color: 'var(--text-on-ink)' }}
        >
          Skip
        </button>
        <button
          type="button"
          disabled={chosen.length === 0 || tooMany || pending}
          onClick={() => run('approve')}
          className="text-[0.82rem] font-semibold px-4 py-2 rounded-sm disabled:opacity-40"
          style={{ background: 'var(--brand-soft)', color: 'var(--on-brand)' }}
        >
          {pending ? 'Working…' : `Generate ${chosen.length || ''}`.trim()}
        </button>
      </div>

      {message && (
        <div
          role="status"
          className="rounded-sm border p-3.5 mb-4 text-[0.85rem]"
          style={{ background: 'var(--ink-card)', borderColor: message.ok ? 'var(--possible)' : 'var(--developing)', color: 'var(--text-on-ink)' }}
        >
          {message.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Category">
        {['All', ...ORDER].filter((c) => c === 'All' || countBy(c) > 0).map((c) => {
          const on = filter === c;
          const n = c === 'All' ? proposals.length : countBy(c);
          return (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setFilter(c)}
              className="text-left rounded-sm border px-3 py-2"
              style={on ? { background: 'var(--brand-soft)', color: 'var(--on-brand)', borderColor: 'var(--brand-soft)' } : { borderColor: 'var(--border)', color: 'var(--text-on-ink)' }}
            >
              <span className="block font-mono text-[0.72rem] uppercase tracking-wide">{c} · {n}</span>
              {c !== 'All' && c !== 'Other' && <span className="block font-mono text-[0.6875rem] opacity-70">{weekly[c] ?? 0} published this week</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3">
        {visible.map((p) => {
          const i = proposals.indexOf(p);
          const isSelected = selected.has(p.id);
          const isOpen = open === p.id;
          return (
            <div
              key={p.id}
              className="rounded-sm border"
              style={{ background: 'var(--ink-card)', borderColor: isSelected ? 'var(--brand-soft)' : 'var(--border)' }}
            >
              <button type="button" onClick={() => toggle(p.id)} className="w-full text-left p-4 flex gap-3 items-start" aria-pressed={isSelected}>
                <span
                  aria-hidden
                  className="shrink-0 mt-0.5 h-5 w-5 rounded-sm border flex items-center justify-center text-[0.8rem]"
                  style={{ borderColor: isSelected ? 'var(--brand-soft)' : 'var(--border)', background: isSelected ? 'var(--brand-soft)' : 'transparent', color: 'var(--ink)' }}
                >
                  {isSelected ? '✓' : ''}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-bold text-[1.05rem] leading-snug" style={{ color: 'var(--text-on-ink)' }}>
                    {p.headline}
                  </span>
                  <span className="block font-mono text-[0.66rem] mt-1.5" style={{ color: 'var(--text-on-ink-dim)' }}>
                    {categories[p.id]} · #{i + 1} · {p.outlets} {p.outlets === 1 ? 'outlet' : 'outlets'} · {p.countries} {p.countries === 1 ? 'country' : 'countries'}
                    {p.newestAt ? ` · latest ${timeAgo(p.newestAt)}` : ''}
                  </span>
                </span>
              </button>
              <div className="px-4 pb-3 pl-12">
                {briefsOn && isSelected && (
                  <button
                    type="button"
                    onClick={() => toggleBrief(p.id)}
                    className="block mb-2 font-mono text-[0.68rem] uppercase tracking-wide px-2.5 py-1.5 rounded-sm border"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-on-ink)' }}
                  >
                    {briefs.has(p.id) ? 'Brief · make it full' : 'Full story · make it a brief'}
                  </button>
                )}
                {p.similarTo && (
                  <p className="text-[0.74rem] leading-snug mb-2" style={{ color: 'var(--developing)' }}>
                    ⚠ Looks like {REPEAT_LABEL[p.similarTo.state] ?? 'an existing story'}
                    {p.similarTo.reason === 'shared_article' ? ' (uses the same article)' : ''}
                    {p.similarTo.state === 'generating' ? '' : ': '}
                    {p.similarTo.state === 'published' && p.similarTo.slug ? (
                      <Link href={`/story/${p.similarTo.slug}`} className="underline">{p.similarTo.headline}</Link>
                    ) : p.similarTo.state === 'generating' ? null : (
                      p.similarTo.headline
                    )}
                    . You can still generate it if it is a real development.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : p.id)}
                  className="font-mono text-[0.66rem] uppercase tracking-wide"
                  style={{ color: 'var(--brand-soft)' }}
                >
                  {isOpen ? 'Hide sources' : `Show ${p.sources.length} ${p.sources.length === 1 ? 'source' : 'sources'}`}
                </button>
                {isOpen && (
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {p.sources.map((s) => (
                      <li key={s.id} className="text-[0.78rem] leading-snug" style={{ color: 'var(--text-body)' }}>
                        <span className="font-mono text-[0.66rem] mr-1.5" style={{ color: 'var(--brand-soft)' }}>
                          {s.domain}
                          {s.country ? ` · ${s.country}` : ''}
                        </span>
                        {s.title}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
