import { supabaseServer } from "./supabase-server";
import { isNewerEvent, shouldReplaceRecord, type MembershipRow } from "./paddle";
import { sendWelcomeEmail } from "./welcomeSend";

// Stores a member's record from any payment provider. Shared by the Razorpay and Polar webhooks.
// Events can arrive out of order, and a reader can hold two subscriptions, so an event only
// replaces the record when it is newer and, for a different subscription, when it is live
// (or the stored one has ended). A reader who was not a member and now is gets a welcome email.
export async function applyMembershipRow(row: MembershipRow): Promise<void> {
  const db = supabaseServer();
  const { data } = await db.from("memberships").select("last_event_at, provider_subscription_id, status").eq("user_id", row.user_id).maybeSingle();
  const stored = data as { last_event_at?: string; provider_subscription_id?: string; status?: string } | null;
  if (!isNewerEvent(stored?.last_event_at, row.last_event_at)) return;
  if (stored?.provider_subscription_id && stored.status && !shouldReplaceRecord({ provider_subscription_id: stored.provider_subscription_id, status: stored.status }, { id: row.provider_subscription_id, status: row.status })) return;

  const { error } = await db.from("memberships").upsert(row, { onConflict: "user_id" });
  if (error) throw new Error(`Failed to save membership: ${error.message}`);

  const live = (st?: string) => st === "active" || st === "trialing";
  if (live(row.status) && !live(stored?.status)) await sendWelcomeEmail(row.user_id);
}
