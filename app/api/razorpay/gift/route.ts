import { NextResponse } from "next/server";
import { createGiftOrder, razorpayGiftConfigured, razorpayKeys } from "@/lib/razorpay";
import { cleanEmail } from "@/lib/waitlist";

// Creates the one-off order for a gift. No account is needed to buy one.
export async function POST(req: Request) {
  if (!razorpayGiftConfigured()) return NextResponse.json({ error: "Gifts open soon." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { email?: string };
  const email = cleanEmail(b.email);
  if (!email) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  try {
    const order = await createGiftOrder(email);
    return NextResponse.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: razorpayKeys().id });
  } catch (e) {
    console.error("razorpay gift order failed:", e);
    return NextResponse.json({ error: "Could not start checkout." }, { status: 500 });
  }
}
