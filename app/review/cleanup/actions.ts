'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { resetStoriesMemo } from '@/lib/stories';
import { isOwnerEmail } from '@/lib/memberAccess';
import { getSessionUser } from '@/lib/supabase-user';
import { supabaseServer } from '@/lib/supabase-server';
import { judgeHeadlines, verdictKey } from '@/lib/sameStory';
import { refreshListingPages, refreshStoryPage } from '@/lib/siteRefresh';
import type { ActionResult } from '../actions';

const PAGE = 15;

async function ownerOnly() {
  const user = await getSessionUser();
  if (!user || !isOwnerEmail(user.email)) throw new Error('Not allowed.');
}

type Source = { url: string; title: string; domain: string } & Record<string, unknown>;
export type Suspect = { slug: string; headline: string; total: number; wrong: { url: string; title: string; domain: string }[] };

// Checks the sources of the next 15 published stories, newest first. Changes nothing.
export async function findWrongSources(offset: number): Promise<ActionResult<{ checked: number; more: boolean; found: Suspect[]; notRun: number }>> {
  try {
    await ownerOnly();
    const from = Math.max(0, Math.floor(Number(offset) || 0));
    const { data, error } = await supabaseServer().from('stories').select('slug, headline, dek, sources').order('created_at', { ascending: false }).order('slug').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { slug: string; headline: string; dek: string | null; sources: Source[] | null }[];
    const signal = AbortSignal.timeout(45_000);
    let notRun = 0;
    const found = await Promise.all(
      rows.map(async (s) => {
        const sources = (s.sources ?? []).filter((x) => x.title && x.url);
        const r = await judgeHeadlines({ headline: s.headline, summary: s.dek }, sources.map((x) => x.title), {}, signal);
        if (r.error) notRun++;
        const wrong = sources.filter((x) => r.verdicts[verdictKey(x.title)] === 0).map(({ url, title, domain }) => ({ url, title, domain }));
        return { slug: s.slug, headline: s.headline, total: (s.sources ?? []).length, wrong };
      }),
    );
    return { ok: true, data: { checked: rows.length, more: rows.length === PAGE, found: found.filter((f) => f.wrong.length), notRun } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' };
  }
}

async function saveSources(slug: string, change: (now: Source[]) => Source[]) {
  const db = supabaseServer();
  const { data, error } = await db.from('stories').select('sources').eq('slug', slug).single();
  if (error || !data) throw new Error('Story not found.');
  const { error: e } = await db.from('stories').update({ sources: change((data.sources ?? []) as Source[]) }).eq('slug', slug);
  if (e) throw new Error(e.message);
  updateTag('stories');
  resetStoriesMemo();
  revalidatePath('/review/manage');
  refreshStoryPage(slug);
  refreshListingPages();
}

// Takes the given articles off one story and hands them back, so they can be restored.
export async function removeSources(slug: string, urls: string[]): Promise<ActionResult<{ removed: Source[] }>> {
  try {
    await ownerOnly();
    const gone = new Set(urls);
    let removed: Source[] = [];
    await saveSources(slug, (now) => {
      removed = now.filter((s) => gone.has(s.url));
      if (removed.length === now.length) throw new Error('That would leave the story with no sources. Unpublish it instead.');
      return now.filter((s) => !gone.has(s.url));
    });
    return { ok: true, data: { removed } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' };
  }
}

export async function restoreSources(slug: string, removed: Source[]): Promise<ActionResult> {
  try {
    await ownerOnly();
    await saveSources(slug, (now) => [...now, ...removed.filter((r) => !now.some((s) => s.url === r.url))]);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Something went wrong.' };
  }
}
