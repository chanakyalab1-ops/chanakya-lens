import { supabaseServer } from "./supabase-server";
import { balanceOf, commissionCents, refFromOrder, withinWindow, type Balance, type OrderLike } from "./creatorProgram";

// Records a paid Polar order that came through a creator link. Safe to call twice for the same order.
export async function recordReferralOrder(order: OrderLike, occurredAt: string): Promise<void> {
  const db = supabaseServer();
  const subId = order.subscription_id ?? null;

  // Renewals may not carry the link, so fall back to the subscription's first order.
  let ref = refFromOrder(order);
  if (!ref && subId) {
    const { data } = await db.from("referral_orders").select("ref").eq("subscription_id", subId).limit(1);
    ref = (data as { ref: string }[] | null)?.[0]?.ref ?? null;
  }
  if (!ref) return;

  // Only links that belong to a creator account earn anything.
  const { data: acct } = await db.from("creator_accounts").select("email").eq("ref", ref).maybeSingle();
  if (!acct) return;
  // A creator does not earn from their own membership.
  const buyerEmail = order.customer?.email?.toLowerCase();
  if (buyerEmail && buyerEmail === (acct as { email: string }).email.toLowerCase()) return;

  let first: Date | null = null;
  if (subId) {
    const { data } = await db.from("referral_orders").select("occurred_at").eq("subscription_id", subId).neq("order_id", order.id).order("occurred_at", { ascending: true }).limit(1);
    const t = (data as { occurred_at: string }[] | null)?.[0]?.occurred_at;
    first = t ? new Date(t) : null;
  }
  const eligible = withinWindow(first, new Date(occurredAt));
  const refunded = order.refunded_amount ?? 0;

  const { error } = await db.from("referral_orders").upsert(
    {
      order_id: order.id,
      ref,
      subscription_id: subId,
      buyer_user_id: order.customer?.external_id ?? null,
      net_cents: order.net_amount,
      refunded_cents: refunded,
      commission_cents: eligible ? commissionCents(order.net_amount, refunded) : 0,
      eligible,
      occurred_at: occurredAt,
    },
    { onConflict: "order_id" },
  );
  if (error) throw new Error(`Could not save referral order: ${error.message}`);
}

// A refund reduces the commission on that order.
export async function applyReferralRefund(order: OrderLike): Promise<void> {
  const db = supabaseServer();
  const { data } = await db.from("referral_orders").select("eligible").eq("order_id", order.id).maybeSingle();
  if (!data) return;
  const refunded = order.refunded_amount ?? 0;
  const eligible = (data as { eligible: boolean }).eligible;
  const { error } = await db.from("referral_orders").update({ refunded_cents: refunded, commission_cents: eligible ? commissionCents(order.net_amount, refunded) : 0 }).eq("order_id", order.id);
  if (error) throw new Error(`Could not apply refund: ${error.message}`);
}

export type CreatorSummary = {
  ref: string;
  name: string;
  email: string;
  waitlist: number;
  digest: number;
  members: number;
  balance: Balance;
  payouts: { amount_cents: number; reference: string; paid_at: string }[];
};

export async function creatorSummary(acct: { email: string; ref: string; name: string }): Promise<CreatorSummary> {
  const db = supabaseServer();
  const count = async (table: string) => {
    const { count: c } = await db.from(table).select("*", { count: "exact", head: true }).eq("ref", acct.ref);
    return c ?? 0;
  };
  const [waitlist, digest, orders, payouts] = await Promise.all([
    count("lens_plus_waitlist"),
    count("digest_signups"),
    db.from("referral_orders").select("subscription_id, net_cents, commission_cents").eq("ref", acct.ref),
    db.from("creator_payouts").select("amount_cents, reference, paid_at").eq("ref", acct.ref).order("paid_at", { ascending: false }),
  ]);
  const o = (orders.data ?? []) as { subscription_id: string | null; net_cents: number; commission_cents: number }[];
  const p = (payouts.data ?? []) as CreatorSummary["payouts"];
  // Members who actually paid: distinct subscriptions with a paying order.
  const members = new Set(o.filter((r) => r.net_cents > 0 && r.subscription_id).map((r) => r.subscription_id)).size;
  return { ...acct, waitlist, digest, members, balance: balanceOf(o.map((r) => r.commission_cents), p.map((r) => r.amount_cents)), payouts: p };
}
