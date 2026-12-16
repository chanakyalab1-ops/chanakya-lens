import { supabaseServer } from "./supabase-server";
import { applyMembershipRow } from "./membershipSave";
import { membershipRowFromRazorpay, noteOf, type RazorpaySubscription } from "./razorpay";
import { createGiftForPayment } from "./giftServer";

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
  await applyMembershipRow(row);
}

export async function createRazorpayGift(orderId: string, notes: Record<string, string> | unknown[] | null | undefined): Promise<void> {
  await createGiftForPayment(`rzp:${orderId}`, noteOf(notes as RazorpaySubscription["notes"], "email"), async () => "");
}
