import { supabaseServer } from "./supabase-server";
import { isNewerEvent, shouldReplaceRecord } from "./paddle";
import { membershipRowFromRazorpay, noteOf, type RazorpaySubscription } from "./razorpay";
import { createGiftForPayment } from "./giftServer";
import { sendWelcomeEmail } from "./welcomeSend";

// Stores a Razorpay subscription as the member's record. Used by the webhook and
// by the browser's confirmation call, so access starts as soon as payment does.
export async function saveRazorpaySubscription(sub: RazorpaySubscription, occurredAt: string, knownUserId?: string): Promise<void> {
  const db = supabaseServer();
  let userId = knownUserId ?? noteOf(sub.notes, "user_id");
  if (!userId) {
    const { data } = await db.from("memberships").select("user_id").eq("provider_subscription_id", sub.id).maybeSingle();
    userId = (data as { user_id?: string } | null)?.user_id;
  }
  if (!userId) throw new Error(`No user for subscription ${sub.id}`);

  const row = membershipRowFromRazorpay(sub, userId, occurredAt);
  // A saved card with no charge yet is not a membership.
  if (row.status === "pending") return;

  const { data } = await db.from("memberships").select("last_event_at, provider_subscription_id, status").eq("user_id", userId).maybeSingle();
  const stored = data as { last_event_at?: string; provider_subscription_id?: string; status?: string } | null;
  if (!isNewerEvent(stored?.last_event_at, occurredAt)) return;
  if (stored?.provider_subscription_id && stored.status && !shouldReplaceRecord({ provider_subscription_id: stored.provider_subscription_id, status: stored.status }, { id: sub.id, status: row.status })) return;

  const { error } = await db.from("memberships").upsert(row, { onConflict: "user_id" });
  if (error) throw new Error(`Failed to save membership: ${error.message}`);

  const live = (st?: string) => st === "active" || st === "trialing";
  if (live(row.status) && !live(stored?.status)) await sendWelcomeEmail(userId);
}

export async function createRazorpayGift(orderId: string, notes: Record<string, string> | unknown[] | null | undefined): Promise<void> {
  await createGiftForPayment(`rzp:${orderId}`, noteOf(notes as RazorpaySubscription["notes"], "email"), async () => "");
}
