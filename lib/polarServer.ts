import { supabaseServer } from "./supabase-server";
import { applyMembershipRow } from "./membershipSave";
import { membershipRowFromPolar, type PolarSubscription } from "./polar";

// Stores a Polar subscription as the member's record. The reader's id travels with the
// payment as Polar's external customer id (set when checkout starts).
// Last resort when Polar did not pass our external id: find the account by the buyer's email.
async function userIdByEmail(email: string | null | undefined): Promise<string | undefined> {
  const want = email?.trim().toLowerCase();
  if (!want) return undefined;
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await supabaseServer().auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) return undefined;
    const hit = data.users.find((u) => u.email?.toLowerCase() === want);
    if (hit) return hit.id;
    if (data.users.length < 1000) return undefined;
  }
  return undefined;
}

export async function savePolarSubscription(sub: PolarSubscription, occurredAt: string): Promise<"saved" | "skipped"> {
  console.log("polar webhook: subscription", sub.id, "status", sub.status, "external_id", sub.customer?.external_id ? "present" : "MISSING");
  let userId = sub.customer?.external_id ?? undefined;
  if (!userId) {
    const { data } = await supabaseServer().from("memberships").select("user_id").eq("provider_subscription_id", sub.id).maybeSingle();
    userId = (data as { user_id?: string } | null)?.user_id;
  }
  if (!userId) {
    userId = await userIdByEmail(sub.customer?.email);
    if (userId) console.log("polar webhook: matched the account by email", sub.id);
  }
  if (!userId) throw new Error(`No user for subscription ${sub.id}`);

  const row = membershipRowFromPolar(sub, userId, occurredAt);
  // A checkout whose first payment has not gone through is not a membership.
  if (row.status === "pending") {
    console.log("polar webhook: skipped, first payment not complete", sub.id, sub.status);
    return "skipped";
  }
  await applyMembershipRow(row);
  console.log("polar webhook: membership saved", sub.id, row.status, "user", userId);
  return "saved";
}
