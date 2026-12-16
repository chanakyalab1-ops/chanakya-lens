import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { createSubscription, planIdFor, razorpayConfigured, razorpayKeys } from "@/lib/razorpay";
import { getMembership, isActiveMember } from "@/lib/membership";

// Starts a Razorpay subscription for the signed-in reader; the browser then opens Checkout with its id.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user?.email) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!razorpayConfigured()) return NextResponse.json({ error: "Payments are not open yet." }, { status: 503 });

  const body = (await req.json().catch(() => ({}))) as { plan?: string };
  const plan = body.plan === "yearly" ? "yearly" : "monthly";
  if (!planIdFor(plan)) return NextResponse.json({ error: "That plan is not available." }, { status: 400 });

  if (isActiveMember(await getMembership(user.id))) return NextResponse.json({ error: "You are already a Lens+ member." }, { status: 409 });

  try {
    const sub = await createSubscription(plan, user.id, user.email);
    return NextResponse.json({ subscriptionId: sub.id, keyId: razorpayKeys().id, email: user.email });
  } catch (e) {
    console.error("razorpay subscribe failed:", e);
    return NextResponse.json({ error: "Could not start checkout." }, { status: 500 });
  }
}
