'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { ClusterSuggestion } from '@/lib/clustering';
import { FactFlags, isClean } from './FactFlags';
import {
  createDraft,
  dismissCandidates,
  generateDraft,
  publishDraft,
  rejectDraft,
  triggerAutoGenerateBatch,
  updateDraft,
  type ArticleRole,
  type Confidence,
  type ImpactNode,
  type StatusTag,
} from './actions';

const PUBLISH_TAGS = ["Strong Off-Lens", "Unique angle", "Breaking", "High quality score"];

type Candidate = {
  id: string;
  url: string;
  title: string;
  source_country: string | null;
  domain: string;
  seen_date: string;
  tone: number | null;
  query_tag: string | null;
};

type Draft = {
  slug: string;
  headline: string;
  dek: string | null;
  body: string | null;
  status: 'developing' | 'settled' | null;
  category: string | null;
  read_time: string | null;
  has_video: boolean | null;
  impact_nodes: ImpactNode[] | null;
  chanakya_analysis: string | null;
  off_lens: string | null;
  workflow_status: string;
  quality_score: number | null;
  fact_check_status: string | null;
  fact_check_flags: unknown;
  created_at: string;
  updated_at: string;
  articles: { candidate_id: string; role: ArticleRole }[];
};

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  direct: '🟠 Direct',
  likely: '🟡 Likely',
  possible: '🟢 Possible',
};

const ROLE_LABEL: Record<ArticleRole, string> = {
  primary: 'Primary',
  local: 'Local coverage',
  international: 'International coverage',
  source: 'Additional source',
};

const CATEGORIES = [
  'Trade & Tariffs',
  'Political',
  'Resources',
  'Tech & Regulation',
  'Security & Conflict',
  'Sports & Power',
];

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ReviewBoard({
  candidates,
  suggestions,
  drafts,
  draftCandidates,
  draftPage,
  draftTotal,
  draftsPerPage,
}: {
  candidates: Candidate[];
  suggestions: ClusterSuggestion[];
  drafts: Draft[];
  draftCandidates: Candidate[];
  draftPage: number;
  draftTotal: number;
  draftsPerPage: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejectingSlug, setRejectingSlug] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");
  const [publishingSlug, setPublishingSlug] = useState<string | null>(null);
  const [publishReason, setPublishReason] = useState<string>("");
  const [publishTags, setPublishTags] = useState<Set<string>>(new Set());
  const [publishRating, setPublishRating] = useState<number>(0);
  const [draftFilter, setDraftFilter] = useState<string>('All');
  const [draftSel, setDraftSel] = useState<Set<string>>(new Set());

  const candidateById = useMemo(
    () => new Map(candidates.map((c) => [c.id, c])),
    [candidates],
  );
  const draftCandidateById = useMemo(
    () => new Map(draftCandidates.map((c) => [c.id, c])),
    [draftCandidates],
  );

  const clusteredIds = useMemo(
    () => new Set(suggestions.flatMap((s) => s.candidateIds)),
    [suggestions],
  );
  const singles = candidates.filter((c) => !clusteredIds.has(c.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectGroup(ids: string[]) {
    setSelected(new Set(ids));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function handleDismiss(ids: string[]) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await dismissCandidates(ids);
        if (!result.ok) throw new Error(result.error);
        ids.forEach((id) => selected.delete(id));
        setSelected(new Set(selected));
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to dismiss.');
      }
    });
  }

  function handleGenerate(ids: string[]) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await generateDraft(ids);
        if (!result.ok) throw new Error(result.error);
        clearSelection();
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to generate draft.');
      }
    });
  }

  // Publishes with no feedback form: one click for drafts that are plainly fine.
  function quickPublish(slugs: string[]) {
    if (slugs.length === 0) return;
    if (slugs.length > 1 && !window.confirm(`Publish ${slugs.length} stories now? Readers who follow their topics may get alerts (at most 3 a day each).`)) return;
    setError(null);
    startTransition(async () => {
      for (const slug of slugs) {
        const result = await publishDraft(slug);
        if (!result.ok) {
          setError(`${slug}: ${result.error}`);
          break;
        }
      }
      setDraftSel(new Set());
      router.refresh();
    });
  }

  function toggleDraft(slug: string) {
    setDraftSel((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  }

  function handlePublish(slug: string) {
    setPublishingSlug(slug);
    setPublishReason("");
    setPublishTags(new Set());
    setPublishRating(0);
  }

  function togglePublishTag(tag: string) {
    setPublishTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }

  function confirmPublish() {
    if (!publishingSlug) return;
    const slug = publishingSlug;
    const feedback = {
      reason: publishReason,
      tags: [...publishTags],
      rating: publishRating || undefined,
    };
    setPublishingSlug(null);
    setPublishReason("");
    setPublishTags(new Set());
    setPublishRating(0);
    setError(null);
    startTransition(async () => {
      try {
        const result = await publishDraft(slug, feedback);
        if (!result.ok) throw new Error(result.error);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to publish.');
      }
    });
  }

  function handleReject(slug: string) {
    setRejectingSlug(slug);
    setRejectReason("");
  }

  function confirmReject() {
    if (!rejectingSlug) return;
    const slug = rejectingSlug;
    const reason = rejectReason;
    setRejectingSlug(null);
    setRejectReason("");
    setError(null);
    startTransition(async () => {
      try {
        const result = await rejectDraft(slug, reason);
        if (!result.ok) throw new Error(result.error);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to reject.");
      }
    });
  }

  function openEditor(draft: Draft) {
    setEditingDraft(draft);
    setEditorOpen(true);
  }

  const selectedCandidates = [...selected]
    .map((id) => candidateById.get(id))
    .filter((c): c is Candidate => Boolean(c));

  // Surface the best-verified draft first -- not for auto-publish (not
  // doing that yet), just so it's obvious at a glance which one to
  // prioritize reviewing while manually training the process.
  const sortedDrafts = useMemo(
    () =>
      [...drafts].sort((a, b) => (b.quality_score ?? -1) - (a.quality_score ?? -1)),
    [drafts],
  );
  const draftCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of sortedDrafts) counts.set(d.category ?? 'Uncategorised', (counts.get(d.category ?? 'Uncategorised') ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [sortedDrafts]);
  const shownDrafts = draftFilter === 'All' ? sortedDrafts : sortedDrafts.filter((d) => (d.category ?? 'Uncategorised') === draftFilter);
  // Quickest to approve: a good score and nothing flagged.
  const goodDrafts = shownDrafts.filter((d) => d.fact_check_status === 'done' && (d.quality_score ?? 0) >= 70 && isClean(d.fact_check_flags));
  const bestDraftSlug =
    sortedDrafts.length > 1 && sortedDrafts[0].quality_score !== null ? sortedDrafts[0].slug : null;

  const editingDraftCandidates = editingDraft
    ? (editingDraft.articles ?? [])
        .map((a) => draftCandidateById.get(a.candidate_id))
        .filter((c): c is Candidate => Boolean(c))
    : [];

  return (
    <div className="min-h-screen bg-[#0B1220] text-[#EDE7DA]">
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between sticky top-0 bg-[#0B1220]/95 backdrop-blur z-10">
        <div>
          <h1 className="font-serif text-2xl tracking-tight">Review queue</h1>
          <p className="font-mono text-xs text-[#8A93A6] mt-1">
            {candidates.length} pending · {suggestions.length} suggested groups ·{' '}
            {draftTotal} drafts in review
          </p>
        </div>

        <div className="flex items-center gap-3">
          {selected.size > 0 && (
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#8A93A6]">
                {selected.size} selected
              </span>
              <button
                onClick={() => handleDismiss([...selected])}
                disabled={isPending}
                className="text-sm px-3 py-1.5 rounded border border-white/15 hover:bg-white/5 disabled:opacity-40"
              >
                Dismiss
              </button>
              <button
                onClick={() => {
                  setEditingDraft(null);
                  setEditorOpen(true);
                }}
                disabled={isPending}
                className="text-sm px-3 py-1.5 rounded bg-[#C97B4A] text-[#0B1220] font-medium hover:bg-[#D98857] disabled:opacity-40"
              >
                Build story from {selected.size}
              </button>
              <button
                onClick={() => handleGenerate([...selected])}
                disabled={isPending}
                className="text-sm px-3 py-1.5 rounded bg-[#6FA98A] text-[#0B1220] font-medium hover:bg-[#7EB899] disabled:opacity-40"
              >
                {isPending ? 'Generating…' : 'Generate draft'}
              </button>
              <button
                onClick={clearSelection}
                className="text-sm text-[#8A93A6] hover:text-[#EDE7DA]"
              >
                Clear
              </button>
            </div>
          )}

          <button
            onClick={() => {
              setError(null);
              startTransition(async () => {
                try {
                  const result = await triggerAutoGenerateBatch(5);
                  if (!result.ok) throw new Error(result.error);
                  router.refresh();
                  setError(`Batch submitted: ${result.data.groupCount} queued (${result.data.batchId.slice(0, 8)}…)`);
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Failed to run batch generate.');
                }
              });
            }}
            disabled={isPending}
            className="text-sm px-3 py-1.5 rounded border border-[#6FA98A]/40 text-[#6FA98A] hover:bg-[#6FA98A]/10 disabled:opacity-40"
          >
            {isPending ? 'Working…' : 'Generate batch now'}
          </button>
        </div>
      </header>

      {error && (
        <div className="mx-6 mt-4 px-4 py-2 rounded border border-red-400/30 bg-red-400/10 text-red-300 text-sm">
          {error}
        </div>
      )}

      <main className="px-6 py-6 space-y-8">
        {drafts.length > 0 && (
          <section>
            <h2 className="font-mono text-xs uppercase tracking-wider text-[#8A93A6] mb-3">
              Drafts in review
            </h2>
            <div className="flex flex-wrap gap-2 mb-3">
              {[['All', sortedDrafts.length] as [string, number], ...draftCategories].map(([c, n]) => (
                <button
                  key={c}
                  onClick={() => setDraftFilter(c)}
                  className={`font-mono text-[0.72rem] uppercase tracking-wide px-3 py-1.5 rounded border ${draftFilter === c ? 'bg-[#6FA98A] text-[#0B1220] border-[#6FA98A]' : 'border-white/15 hover:bg-white/5'}`}
                >
                  {c} · {n}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
              <button onClick={() => setDraftSel(new Set(goodDrafts.map((d) => d.slug)))} disabled={goodDrafts.length === 0} className="px-3 py-1.5 rounded border border-white/15 hover:bg-white/5 disabled:opacity-40">
                Select 70+ with no warnings ({goodDrafts.length})
              </button>
              {draftSel.size > 0 && (
                <>
                  <button onClick={() => quickPublish([...draftSel])} disabled={isPending} className="px-3 py-1.5 rounded bg-[#6FA98A] text-[#0B1220] font-medium disabled:opacity-40">
                    {isPending ? 'Publishing…' : `Publish ${draftSel.size} selected`}
                  </button>
                  <button onClick={() => setDraftSel(new Set())} className="underline text-[#8A93A6]">Clear</button>
                </>
              )}
            </div>
            <div className="space-y-2">
              {shownDrafts.map((d) => (
                <div
                  key={d.slug}
                  className={`flex items-center justify-between border rounded px-4 py-3 bg-white/[0.02] ${
                    d.slug === bestDraftSlug ? 'border-[#6FA98A]/60' : 'border-white/10'
                  }`}
                >
                  <input type="checkbox" checked={draftSel.has(d.slug)} onChange={() => toggleDraft(d.slug)} aria-label={`Select ${d.headline}`} className="h-4 w-4 mr-3 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {d.slug === bestDraftSlug && (
                        <span className="text-[0.65rem] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#6FA98A]/15 text-[#6FA98A]">
                          ★ Best match to sources
                        </span>
                      )}
                      {d.fact_check_status === 'done' && d.quality_score !== null && (
                        <span
                          className="text-[0.65rem] font-mono px-1.5 py-0.5 rounded"
                          style={{
                            color: d.quality_score >= 70 ? '#6FA98A' : d.quality_score >= 40 ? '#C9A94E' : '#C97B4A',
                            background: 'rgba(255,255,255,0.05)',
                          }}
                        >
                          Matches sources: {d.quality_score}/100
                        </span>
                      )}
                      {d.fact_check_status === 'done' && d.quality_score === null && (
                        <span className="text-[0.65rem] font-mono px-1.5 py-0.5 rounded text-[#8A93A6] bg-white/5">Not checked: no source text</span>
                      )}
                      {!d.impact_nodes?.length && !d.chanakya_analysis && (
                        <span className="text-[0.65rem] font-mono uppercase px-1.5 py-0.5 rounded text-[#8A93A6] bg-white/5">Brief</span>
                      )}
                      {d.fact_check_status === 'failed' && (
                        <span className="text-[0.65rem] font-mono px-1.5 py-0.5 rounded text-red-300 bg-red-400/10">
                          ⚠ Fact-check failed
                        </span>
                      )}
                    </div>
                    <div className="font-serif text-lg mt-1">{d.headline}</div>
                    <div className="font-mono text-xs text-[#8A93A6] mt-1">
                      {d.category && `${d.category} · `}
                      {d.status === 'developing' && '🔴 Developing · '}
                      {d.status === 'settled' && '⚪ Settled · '}
                      {d.articles.length} source{d.articles.length === 1 ? '' : 's'} ·
                      updated {formatDate(d.updated_at)}
                    </div>
                    <FactFlags flags={d.fact_check_flags} />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openEditor(d)}
                      disabled={isPending}
                      className="text-sm px-3 py-1.5 rounded border border-white/15 hover:bg-white/5 disabled:opacity-40"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleReject(d.slug)}
                      disabled={isPending}
                      className="text-sm px-3 py-1.5 rounded border border-white/15 hover:bg-white/5 disabled:opacity-40"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => quickPublish([d.slug])}
                      disabled={isPending}
                      className="text-sm px-3 py-1.5 rounded bg-[#6FA98A] text-[#0B1220] font-medium hover:bg-[#7EB899] disabled:opacity-40"
                    >
                      Publish
                    </button>
                    <button
                      onClick={() => handlePublish(d.slug)}
                      disabled={isPending}
                      title="Publish and leave feedback on this draft"
                      className="text-sm px-3 py-1.5 rounded border border-white/15 hover:bg-white/5 disabled:opacity-40"
                    >
                      + Feedback
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {draftTotal > draftsPerPage && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
                <span className="font-mono text-xs text-[#8A93A6]">
                  Page {draftPage} of {Math.ceil(draftTotal / draftsPerPage)} · {draftTotal} total
                </span>
                <div className="flex gap-2">
                  {draftPage > 1 && (
                    <a
                      href={`/review?draftPage=${draftPage - 1}`}
                      className="text-sm px-3 py-1.5 rounded border border-white/15 hover:bg-white/5"
                    >
                      ← Prev
                    </a>
                  )}
                  {draftPage < Math.ceil(draftTotal / draftsPerPage) && (
                    <a
                      href={`/review?draftPage=${draftPage + 1}`}
                      className="text-sm px-3 py-1.5 rounded border border-white/15 hover:bg-white/5"
                    >
                      Next →
                    </a>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {suggestions.length > 0 && (
          <section>
            <h2 className="font-mono text-xs uppercase tracking-wider text-[#8A93A6] mb-3">
              Suggested groups
            </h2>
            <div className="space-y-3">
              {suggestions.map((group) => (
                <div
                  key={group.key}
                  className="border border-white/10 rounded px-4 py-3 bg-white/[0.02]"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs text-[#8A93A6]">
                      {group.candidateIds.length} related articles
                    </span>
                    <button
                      onClick={() => selectGroup(group.candidateIds)}
                      className="font-mono text-xs text-[#C97B4A] hover:underline"
                    >
                      select all
                    </button>
                  </div>
                  <div className="space-y-1">
                    {group.candidateIds.map((id) => {
                      const c = candidateById.get(id);
                      if (!c) return null;
                      return (
                        <CandidateRow
                          key={id}
                          candidate={c}
                          checked={selected.has(id)}
                          onToggle={() => toggle(id)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="font-mono text-xs uppercase tracking-wider text-[#8A93A6] mb-3">
            Ungrouped
          </h2>
          <div className="space-y-1">
            {singles.map((c) => (
              <CandidateRow
                key={c.id}
                candidate={c}
                checked={selected.has(c.id)}
                onToggle={() => toggle(c.id)}
                showDismiss
                onDismiss={() => handleDismiss([c.id])}
              />
            ))}
            {singles.length === 0 && (
              <p className="font-mono text-xs text-[#8A93A6]">
                Nothing ungrouped right now.
              </p>
            )}
          </div>
        </section>
      </main>

      {rejectingSlug && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-20">
          <div className="bg-[#0F1826] border border-white/10 rounded-lg p-6 w-full max-w-sm space-y-4">
            <h3 className="font-serif text-lg">Why reject this draft?</h3>
            <div className="grid grid-cols-2 gap-2">
              {["Duplicate", "Stale / outdated", "Too thin", "Wrong framing", "Bad sources", "Off-brand", "Low quality score", "Other"].map((r) => (
                <button key={r} onClick={() => setRejectReason(r)}
                  className={`text-sm px-3 py-2 rounded border ${rejectReason === r ? "border-[#C97B4A] bg-[#C97B4A]/10" : "border-white/15 hover:bg-white/5"}`}>
                  {r}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setRejectingSlug(null)} className="text-sm px-4 py-2 rounded border border-white/15 hover:bg-white/5">Cancel</button>
              <button onClick={confirmReject} disabled={!rejectReason} className="text-sm px-4 py-2 rounded bg-red-500/80 text-white font-medium hover:bg-red-500 disabled:opacity-40">Confirm reject</button>
            </div>
          </div>
        </div>
      )}

      {publishingSlug && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-20">
          <div className="bg-[#0F1826] border border-white/10 rounded-lg p-6 w-full max-w-sm space-y-4">
            <h3 className="font-serif text-lg">Why is this story worth publishing?</h3>
            <div className="grid grid-cols-2 gap-2">
              {PUBLISH_TAGS.map((tag) => (
                <button key={tag} onClick={() => togglePublishTag(tag)}
                  className={`text-sm px-3 py-2 rounded border ${publishTags.has(tag) ? "border-[#6FA98A] bg-[#6FA98A]/10" : "border-white/15 hover:bg-white/5"}`}>
                  {tag}
                </button>
              ))}
            </div>
            <textarea
              value={publishReason}
              onChange={(e) => setPublishReason(e.target.value)}
              placeholder="Anything else worth noting (optional)"
              rows={3}
              className="w-full text-sm rounded border border-white/15 bg-transparent px-3 py-2 outline-none focus:border-[#6FA98A]"
            />
            <div>
              <div className="font-mono text-xs uppercase tracking-wider text-[#8A93A6] mb-2">Quality signal</div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => setPublishRating(publishRating === n ? 0 : n)}
                    aria-label={`${n} star${n === 1 ? '' : 's'}`}
                    className="text-2xl leading-none hover:opacity-80"
                    style={{ color: n <= publishRating ? '#C97B4A' : '#3A4256' }}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setPublishingSlug(null)} className="text-sm px-4 py-2 rounded border border-white/15 hover:bg-white/5">Cancel</button>
              <button onClick={confirmPublish} className="text-sm px-4 py-2 rounded bg-[#6FA98A] text-[#0B1220] font-medium hover:bg-[#7EB899]">Confirm publish</button>
            </div>
          </div>
        </div>
      )}

      {editorOpen && (
        <StoryEditor
          candidates={editingDraft ? editingDraftCandidates : selectedCandidates}
          existingSlug={editingDraft?.slug ?? null}
          initial={
            editingDraft
              ? {
                  headline: editingDraft.headline,
                  dek: editingDraft.dek ?? '',
                  body: editingDraft.body ?? '',
                  category: editingDraft.category ?? CATEGORIES[0],
                  readTime: editingDraft.read_time ?? '',
                  hasVideo: editingDraft.has_video ?? false,
                  statusTag: editingDraft.status,
                  impactNodes: editingDraft.impact_nodes ?? [],
                  chanakyaAnalysis: editingDraft.chanakya_analysis ?? '',
                  offLens: editingDraft.off_lens ?? '',
                  roles: Object.fromEntries(
                    editingDraft.articles.map((a) => [a.candidate_id, a.role]),
                  ),
                }
              : null
          }
          onClose={() => {
            setEditorOpen(false);
            setEditingDraft(null);
          }}
          onSaved={() => {
            setEditorOpen(false);
            setEditingDraft(null);
            clearSelection();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function CandidateRow({
  candidate,
  checked,
  onToggle,
  showDismiss,
  onDismiss,
}: {
  candidate: Candidate;
  checked: boolean;
  onToggle: () => void;
  showDismiss?: boolean;
  onDismiss?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 py-1.5 px-2 rounded hover:bg-white/[0.03]">
      <input type="checkbox" checked={checked} onChange={onToggle} className="shrink-0" />
      <a
        href={candidate.url}
        target="_blank"
        rel="noreferrer"
        className="flex-1 text-sm truncate hover:underline"
        title={candidate.title}
      >
        {candidate.title}
      </a>
      <span className="font-mono text-xs text-[#8A93A6] shrink-0">
        {candidate.source_country ?? candidate.domain}
      </span>
      <span className="font-mono text-xs text-[#8A93A6] shrink-0 w-32 text-right">
        {formatDate(candidate.seen_date)}
      </span>
      {showDismiss && (
        <button
          onClick={onDismiss}
          className="font-mono text-xs text-[#8A93A6] hover:text-red-300 shrink-0"
        >
          dismiss
        </button>
      )}
    </div>
  );
}

type EditorInitial = {
  headline: string;
  dek: string;
  body: string;
  category: string;
  readTime: string;
  hasVideo: boolean;
  statusTag: StatusTag;
  impactNodes: ImpactNode[];
  chanakyaAnalysis: string;
  offLens: string;
  roles: Record<string, ArticleRole>;
};

function StoryEditor({
  candidates,
  existingSlug,
  initial,
  onClose,
  onSaved,
}: {
  candidates: Candidate[];
  existingSlug: string | null;
  initial: EditorInitial | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [headline, setHeadline] = useState(initial?.headline ?? '');
  const [dek, setDek] = useState(initial?.dek ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [category, setCategory] = useState(initial?.category ?? CATEGORIES[0]);
  const [readTime, setReadTime] = useState(initial?.readTime ?? '');
  const [hasVideo, setHasVideo] = useState(initial?.hasVideo ?? false);
  const [statusTag, setStatusTag] = useState<StatusTag>(initial?.statusTag ?? null);
  const [roles, setRoles] = useState<Record<string, ArticleRole>>(
    initial?.roles ??
      Object.fromEntries(candidates.map((c, i) => [c.id, i === 0 ? 'primary' : 'source'])),
  );
  const [impactNodes, setImpactNodes] = useState<ImpactNode[]>(initial?.impactNodes ?? []);
  const [chanakyaAnalysis, setChanakyaAnalysis] = useState(initial?.chanakyaAnalysis ?? '');
  const [offLens, setOffLens] = useState(initial?.offLens ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectingSlug, setRejectingSlug] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");

  function addNode() {
    setImpactNodes((n) => [...n, { audience: '', mechanism: '', confidence: 'likely' }]);
  }
  function updateNode(i: number, patch: Partial<ImpactNode>) {
    setImpactNodes((n) => n.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  }
  function removeNode(i: number) {
    setImpactNodes((n) => n.filter((_, idx) => idx !== i));
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      const payload = {
        headline,
        dek,
        body,
        category,
        readTime,
        hasVideo,
        statusTag,
        articles: candidates.map((c) => ({
          candidateId: c.id,
          role: roles[c.id] ?? 'source',
        })),
        chanakyaAnalysis,
        offLens,
        impactNodes: impactNodes.filter(
          (n) => n.audience.trim().length > 0 && n.mechanism.trim().length > 0,
        ),
      };
      const result = existingSlug ? await updateDraft(existingSlug, payload) : await createDraft(payload);
      if (!result.ok) throw new Error(result.error);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save draft.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex justify-end z-20">
      <div className="w-full max-w-2xl h-full bg-[#0F1826] border-l border-white/10 overflow-y-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl">{existingSlug ? 'Edit draft' : 'New story draft'}</h2>
          <button onClick={onClose} className="text-[#8A93A6] hover:text-[#EDE7DA]">
            ✕
          </button>
        </div>

        {error && (
          <div className="px-4 py-2 rounded border border-red-400/30 bg-red-400/10 text-red-300 text-sm">
            {error}
          </div>
        )}

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Headline
          </label>
          <input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 font-serif text-lg"
            placeholder="Story headline"
          />
        </div>

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Dek
          </label>
          <input
            value={dek}
            onChange={(e) => setDek(e.target.value)}
            className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
            placeholder="One-line subhead"
          />
        </div>

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Body
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={6}
            className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
            placeholder="Factual brief — what happened"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
              Read time
            </label>
            <input
              value={readTime}
              onChange={(e) => setReadTime(e.target.value)}
              className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
              placeholder="4 min"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hasVideo}
            onChange={(e) => setHasVideo(e.target.checked)}
          />
          Has video embed
        </label>

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Status tag (optional — only when unsettled-ness matters)
          </label>
          <div className="mt-1 flex gap-2">
            {(
              [
                [null, 'None'],
                ['developing', '🔴 Developing'],
                ['settled', '⚪ Settled'],
              ] as [StatusTag, string][]
            ).map(([value, label]) => (
              <button
                key={label}
                onClick={() => setStatusTag(value)}
                className={`text-sm px-3 py-1.5 rounded border ${
                  statusTag === value
                    ? 'border-[#C97B4A] bg-[#C97B4A]/10'
                    : 'border-white/15 hover:bg-white/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Source articles ({candidates.length})
          </label>
          <div className="mt-2 space-y-2">
            {candidates.map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-2 border border-white/10 rounded px-3 py-2"
              >
                <span className="flex-1 text-sm truncate" title={c.title}>
                  {c.title}
                </span>
                <span className="font-mono text-xs text-[#8A93A6] shrink-0">
                  {c.source_country ?? c.domain}
                </span>
                <select
                  value={roles[c.id]}
                  onChange={(e) =>
                    setRoles((r) => ({ ...r, [c.id]: e.target.value as ArticleRole }))
                  }
                  className="bg-white/[0.03] border border-white/10 rounded text-xs px-2 py-1"
                >
                  {(Object.keys(ROLE_LABEL) as ArticleRole[]).map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABEL[role]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
              How Could This Affect You (optional — skip if it doesn&apos;t earn a place)
            </label>
            <button
              onClick={addNode}
              className="font-mono text-xs text-[#C97B4A] hover:underline"
            >
              + add
            </button>
          </div>
          <div className="mt-2 space-y-3">
            {impactNodes.map((n, i) => (
              <div key={i} className="border border-white/10 rounded p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={n.confidence}
                    onChange={(e) =>
                      updateNode(i, { confidence: e.target.value as Confidence })
                    }
                    className="bg-white/[0.03] border border-white/10 rounded text-xs px-2 py-1"
                  >
                    {(Object.keys(CONFIDENCE_LABEL) as Confidence[]).map((c) => (
                      <option key={c} value={c}>
                        {CONFIDENCE_LABEL[c]}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => removeNode(i)}
                    className="ml-auto text-[#8A93A6] hover:text-red-300 text-xs"
                  >
                    remove
                  </button>
                </div>
                <input
                  value={n.audience}
                  onChange={(e) => updateNode(i, { audience: e.target.value })}
                  className="w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
                  placeholder="If you... (audience)"
                />
                <textarea
                  value={n.mechanism}
                  onChange={(e) => updateNode(i, { mechanism: e.target.value })}
                  rows={2}
                  className="w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
                  placeholder="Mechanism — how this actually affects them"
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Chanakya&apos;s Move (optional — whose move this was, what they&apos;re betting on)
          </label>
          <textarea
            value={chanakyaAnalysis}
            onChange={(e) => setChanakyaAnalysis(e.target.value)}
            rows={4}
            className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
            placeholder="Strategic read — the section that earns the Chanakya name"
          />
        </div>

        <div>
          <label className="font-mono text-xs uppercase tracking-wider text-[#8A93A6]">
            Off-Lens (optional — who&apos;s covering this, from where, and where framing diverges)
          </label>
          <textarea
            value={offLens}
            onChange={(e) => setOffLens(e.target.value)}
            rows={4}
            className="mt-1 w-full bg-white/[0.03] border border-white/10 rounded px-3 py-2 text-sm"
            placeholder="Geographic coverage gap + framing divergence"
          />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
          <button
            onClick={onClose}
            className="text-sm px-4 py-2 rounded border border-white/15 hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !headline.trim() || !body.trim()}
            className="text-sm px-4 py-2 rounded bg-[#C97B4A] text-[#0B1220] font-medium hover:bg-[#D98857] disabled:opacity-40"
          >
            {saving ? 'Saving…' : existingSlug ? 'Save changes' : 'Save draft'}
          </button>
        </div>
      </div>
    </div>
  );
}
