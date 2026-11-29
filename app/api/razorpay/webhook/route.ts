import { NextResponse } from "next/server";
import { cleanSecret } from "@/lib/paddle";
import { verifyRazorpayWebhook, type RazorpaySubscription } from "@/lib/razorpay";
import { createRazorpayGift, saveRazorpaySubscription } from "@/lib/razorpayServer";
import { sendAlert } from "@/lib/alerts";

type Event = {
  event: string;
  created_at?: number;
  payload?: {
    subscription?: { entity?: RazorpaySubscription };
    order?: { entity?: { id: string; notes?: Record<string, string> | unknown[] } };
    payment?: { entity?: { order_id?: string | null; notes?: Record<string, string> | unknown[] } };
  };
};

export async function POST(req: Request) {
  const secret = cleanSecret(process.env.RAZORPAY_WEBHOOK_SECRET ?? "");
  if (!secret) return NextResponse.json({ error: "Webhook not configured." }, { status: 503 });

  const body = await req.text();
  if (!verifyRazorpayWebhook(body, req.headers.get("x-razorpay-signature"), secret)) {
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }

  const event = JSON.parse(body) as Event;
  const occurredAt = new Date((event.created_at ?? Date.now() / 1000) * 1000).toISOString();
  console.log("razorpay webhook", event.event);

  try {
    const sub = event.payload?.subscription?.entity;
    if (event.event.startsWith("subscription.") && sub) await saveRazorpaySubscription(sub, occurredAt);
    // A paid gift order makes a gift code (once per order; the browser call may have made it first).
    else if (event.event === "order.paid") {
      const order = event.payload?.order?.entity;
      if (order?.notes && !Array.isArray(order.notes) && order.notes.gift) await createRazorpayGift(order.id, order.notes);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sendAlert("razorpay-webhook", `${event.event}: ${msg}`);
    // 500 makes Razorpay retry, so a brief database error does not lose a payment.
    return NextResponse.json({ error: "Handler failed." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
