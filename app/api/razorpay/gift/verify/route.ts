import { NextResponse } from "next/server";
import { fetchOrder, razorpayKeys, verifyOrderPayment } from "@/lib/razorpay";
import { createRazorpayGift } from "@/lib/razorpayServer";

// Called by the browser after a gift payment. The signed payment is proof, so the
// code is made and emailed straight away; the webhook is the backup and cannot duplicate it.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string };
  if (!verifyOrderPayment(b.razorpay_order_id ?? "", b.razorpay_payment_id ?? "", b.razorpay_signature ?? "", razorpayKeys().secret)) {
    return NextResponse.json({ error: "Could not confirm the payment." }, { status: 400 });
  }
  try {
    const order = await fetchOrder(b.razorpay_order_id as string);
    await createRazorpayGift(order.id, order.notes);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("razorpay gift verify failed:", e);
    return NextResponse.json({ ok: true, pending: true });
  }
}
