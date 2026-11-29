import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { cancelSubscription } from "@/lib/razorpay";
import { supabaseServer } from "@/lib/supabase-server";

// Razorpay has no customer portal, so cancelling happens here. The member keeps
// access until the end of the period already paid for.
export async function POST() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const db = supabaseServer();
  const { data } = await db.from("memberships").select("provider_customer_id, provider_subscription_id").eq("user_id", user.id).maybeSingle();
  const m = data as { provider_customer_id: string; provider_subscription_id: string } | null;
  if (!m || !m.provider_customer_id.startsWith("rzp:")) return NextResponse.json({ error: "No Razorpay subscription found." }, { status: 404 });

  try {
    await cancelSubscription(m.provider_subscription_id);
    await db.from("memberships").update({ cancel_at_period_end: true, updated_at: new Date().toISOString() }).eq("user_id", user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("razorpay cancel failed:", e);
    return NextResponse.json({ error: "Could not cancel. Please email us and we will do it." }, { status: 500 });
  }
}
