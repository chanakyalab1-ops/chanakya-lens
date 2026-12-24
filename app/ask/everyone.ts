'use server';

import { geminiKey } from '@/lib/geminiKey';
import { getSessionUser } from '@/lib/supabase-user';
import { supabaseServer } from '@/lib/supabase-server';
import { getAllStories, getStoryBySlug } from '@/lib/stories';
import { listPosts } from '@/lib/analystDesk';
import { ALL_ENTITIES } from '@/lib/lens';
import { paidAccess } from '@/lib/entitlements';
import { ASK_DAILY_LIMIT, ASK_GLOBAL_DAILY_LIMIT, cleanQuestion, parseVerdict, type Verdict } from '@/lib/ask';
import { FREE_ASK_DAILY_LIMIT, buildCheckPromptDocs, buildPrompt, citedDocs, deskDocs, hubDocs, scoreDocs, storyDocs, stripCitations, type AskDoc } from '@/lib/askDocs';

export type AskBoxResult =
  | { ok: true; answer: string; sources: { title: string; href: string }[]; left: number; verdict?: Verdict }
  | { ok: false; error: string; needsLogin?: boolean };

const dayAgo = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
const NOT_COVERED = 'Our coverage does not answer that yet.';

// Answers a question from our own published material only (stories, Lens
// backgrounds, Analyst Desk pieces) using Gemini. Free accounts get a few a day,
// and a site-wide cap keeps the free quota from running out. The question text is
// not stored; only that a question was asked.
export async function askEveryone(rawQuestion: string, mode: 'ask' | 'check' = 'ask'): Promise<AskBoxResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Sign in to ask a question. It is free.', needsLogin: true };
  const question = cleanQuestion(rawQuestion);
  if (question.length < 8) return { ok: false, error: mode === 'check' ? 'Type the full claim.' : 'Ask a full question.' };
  const apiKey = geminiKey();
  if (!apiKey) return { ok: false, error: 'Ask the Lens is not set up.' };

  const [stories, posts] = await Promise.all([getAllStories(), listPosts({ status: 'published' })]);
  const docs = scoreDocs(question, [...storyDocs(stories), ...hubDocs(ALL_ENTITIES), ...deskDocs(posts)]);
  if (docs.length === 0) {
    if (mode === 'check') return { ok: true, verdict: 'NOT COVERED', answer: 'We have not covered this, so we cannot confirm or deny it.', sources: [], left: -1 };
    return { ok: true, answer: NOT_COVERED, sources: [], left: -1 };
  }

  // Give the best story matches their full text, not just the summary.
  const rich: AskDoc[] = await Promise.all(
    docs.map(async (d) => {
      if (d.kind !== 'story' || docs.filter((x) => x.kind === 'story').indexOf(d) >= 3) return d;
      const full = await getStoryBySlug(d.id.slice('story-'.length));
      return full ? { ...d, text: `${d.text} ${full.body.replace(/\s+/g, ' ').slice(0, 700)}` } : d;
    }),
  );

  const db = supabaseServer();
  const [mine, all] = await Promise.all([
    db.from('ask_log').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', dayAgo()),
    db.from('ask_log').select('id', { count: 'exact', head: true }).gte('created_at', dayAgo()),
  ]);
  if (mine.error || all.error) return { ok: false, error: 'Ask the Lens is not ready yet.' };
  const used = mine.count ?? 0;
  // Lens+ members (and the owner) get the larger daily allowance; everyone else gets one.
  const access = await paidAccess(user);
  const limit = access === 'allowed' ? ASK_DAILY_LIMIT : FREE_ASK_DAILY_LIMIT;
  if (used >= limit) return { ok: false, error: `You have used your ${limit === 1 ? 'question' : `${limit} questions`} for today. Try again tomorrow.${access === 'locked' ? ' Lens+ members get more.' : ''}` };
  if ((all.count ?? 0) >= ASK_GLOBAL_DAILY_LIMIT) return { ok: false, error: 'Ask the Lens is busy today. Try again tomorrow.' };

  const { system, user: prompt } = mode === 'check' ? buildCheckPromptDocs(question, rich) : buildPrompt(question, rich);
  let answer = '';
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1500 },
      }),
    });
    if (res.status === 429) return { ok: false, error: 'Ask the Lens is busy right now. Try again in a few minutes.' };
    if (!res.ok) {
      // Shows in the Vercel logs only; never sent to the reader.
      console.error('askEveryone: Gemini returned', res.status, (await res.text()).slice(0, 300));
      return { ok: false, error: 'Could not answer right now. Try again.' };
    }
    const data = (await res.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } };
    answer = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
    if (!answer) console.error('askEveryone: empty Gemini answer', data.candidates?.[0]?.finishReason ?? 'no candidate', data.promptFeedback?.blockReason ?? '');
  } catch (e) {
    console.error('askEveryone: Gemini request failed', e instanceof Error ? e.message : e);
    return { ok: false, error: 'Could not answer right now. Try again.' };
  }
  if (!answer) return { ok: false, error: 'Could not answer right now. Try again.' };

  await db.from('ask_log').insert({ user_id: user.id });
  const sources = citedDocs(answer, rich).map((d) => ({ title: d.title, href: d.href }));
  const left = limit - used - 1;
  if (mode === 'check') {
    const { verdict, text } = parseVerdict(answer);
    return { ok: true, verdict, answer: stripCitations(text), sources, left };
  }
  return { ok: true, answer: stripCitations(answer), sources, left };
}
