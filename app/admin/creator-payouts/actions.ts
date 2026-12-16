'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/lib/supabase-user';
import { isOwnerEmail } from '@/lib/memberAccess';
import { supabaseServer } from '@/lib/supabase-server';
import { sanitizeRef } from '@/lib/referral';
import { creatorSummary } from '@/lib/creatorServer';

type Result = { ok: boolean; error?: string };

async function owner(): Promise<boolean> {
  const user = await getSessionUser();
  return !!user && isOwnerEmail(user.email);
}

export async function addCreatorAccount(input: { email: string; ref: string; name: string }): Promise<Result> {
  if (!(await owner())) return { ok: false, error: 'Not allowed.' };
  const email = (input.email ?? '').trim().toLowerCase();
  const ref = sanitizeRef(input.ref);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'That email does not look right.' };
  if (!ref) return { ok: false, error: 'The link name needs 2 to 40 letters, numbers, - or _.' };
  const { error } = await supabaseServer().from('creator_accounts').insert({ email, ref, name: (input.name ?? '').trim().slice(0, 100) });
  if (error) return { ok: false, error: error.code === '23505' ? 'That email or link name is already in use.' : 'Could not save. Has supabase/creator-program.sql been run?' };
  revalidatePath('/admin/creator-payouts');
  return { ok: true };
}

export async function recordPayout(input: { ref: string; dollars: string; reference: string }): Promise<Result> {
  if (!(await owner())) return { ok: false, error: 'Not allowed.' };
  const ref = sanitizeRef(input.ref);
  const cents = Math.round(Number(input.dollars) * 100);
  if (!ref || !Number.isFinite(cents) || cents <= 0) return { ok: false, error: 'Enter an amount in dollars.' };
  const db = supabaseServer();
  const { data: acct } = await db.from('creator_accounts').select('email, ref, name').eq('ref', ref).maybeSingle();
  if (!acct) return { ok: false, error: 'No creator with that link name.' };
  const s = await creatorSummary(acct as { email: string; ref: string; name: string });
  if (cents > s.balance.owedCents) return { ok: false, error: 'That is more than they are owed.' };
  const { error } = await db.from('creator_payouts').insert({ ref, amount_cents: cents, reference: (input.reference ?? '').trim().slice(0, 200) });
  if (error) return { ok: false, error: 'Could not save the payout.' };
  revalidatePath('/admin/creator-payouts');
  return { ok: true };
}
