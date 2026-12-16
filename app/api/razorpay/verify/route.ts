import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { fetchSubscription, noteOf, razorpayKeys, verifySubscriptionPayment } from "@/lib/razorpay";
import { saveRazorpaySubscription } from "@/lib/razorpayServer";

// The browser calls this once Checkout succeeds. The signature proves the payment is real,
// so membership starts now instead of waiting for the webhook.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const b = (await req.json().catch(() => ({}))) as { razorpay_payment_id?: string; razorpay_subscription_id?: string; razorpay_signature?: string };
  const { secret } = razorpayKeys();
  if (!verifySubscriptionPayment(b.razorpay_payment_id ?? "", b.razorpay_subscription_id ?? "", b.razorpay_signature ?? "", secret)) {
    return NextResponse.json({ error: "Could not confirm the payment." }, { status: 400 });
  }

  try {
    const sub = await fetchSubscription(b.razorpay_subscription_id as string);
    // Only the reader who started this subscription may claim it.
    if (noteOf(sub.notes, "user_id") !== user.id) return NextResponse.json({ error: "Could not confirm the payment." }, { status: 403 });
    await saveRazorpaySubscription(sub, new Date().toISOString(), user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    // The webhook will still record the payment, so this is not fatal for the reader.
    console.error("razorpay verify failed:", e);
    return NextResponse.json({ ok: true, pending: true });
  }
}
