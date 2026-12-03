import { createHmac, timingSafeEqual } from "crypto";
import { cleanSecret, type MembershipRow } from "./paddle";

// Razorpay, used beside Paddle when PAYMENT_PROVIDER=razorpay. Checkout runs in
// the browser with Razorpay Checkout.js; the server creates subscriptions and
// orders, checks signatures and handles webhooks.
// Environment variables:
//   RAZORPAY_KEY_ID            "rzp_test_..." (test) or "rzp_live_..."
//   RAZORPAY_KEY_SECRET        the matching secret (Vercel env only, never in code)
//   RAZORPAY_WEBHOOK_SECRET    the secret typed into the Razorpay webhook form
//   RAZORPAY_PLAN_ID_MONTHLY   plan created in the dashboard ("plan_...")
//   RAZORPAY_PLAN_ID_YEARLY    optional yearly plan
//   RAZORPAY_GIFT_AMOUNT       gift price in the smallest unit (cents), e.g. 2999
//   RAZORPAY_CURRENCY          defaults to USD

const API = "https://api.razorpay.com/v1";

export function razorpayKeys(): { id: string; secret: string } {
  return { id: cleanSecret(process.env.RAZORPAY_KEY_ID ?? ""), secret: cleanSecret(process.env.RAZORPAY_KEY_SECRET ?? "") };
}

export function razorpayConfigured(): boolean {
  const k = razorpayKeys();
  return !!k.id && !!k.secret && !!process.env.RAZORPAY_PLAN_ID_MONTHLY;
}

export function razorpayGiftConfigured(): boolean {
  const k = razorpayKeys();
  return !!k.id && !!k.secret && Number(process.env.RAZORPAY_GIFT_AMOUNT) > 0;
}

export type RazorpaySubscription = {
  id: string;
  plan_id?: string;
  customer_id?: string | null;
  status: string;
  current_end?: number | null;
  has_scheduled_changes?: boolean;
  notes?: Record<string, string> | unknown[] | null;
};

// Razorpay returns notes as [] when there are none, so read them defensively.
export function noteOf(notes: RazorpaySubscription["notes"] | undefined, key: string): string | undefined {
  if (!notes || Array.isArray(notes)) return undefined;
  const v = notes[key];
  return typeof v === "string" && v ? v : undefined;
}

export async function razorpayApi<T>(path: string, method: "GET" | "POST", body?: unknown): Promise<T> {
  const { id, secret } = razorpayKeys();
  if (!id || !secret) throw new Error("Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET env var.");
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) throw new Error(`Razorpay error (${res.status}): ${json.error?.description ?? "request failed"}`);
  return json;
}

// total_count is how many billing cycles the subscription may run (Razorpay needs a limit).
const CYCLES = { monthly: 120, yearly: 10 } as const;

export function planIdFor(plan: "monthly" | "yearly"): string {
  return (plan === "yearly" ? process.env.RAZORPAY_PLAN_ID_YEARLY : process.env.RAZORPAY_PLAN_ID_MONTHLY)?.trim() ?? "";
}

export function createSubscription(plan: "monthly" | "yearly", userId: string, email: string) {
  return razorpayApi<RazorpaySubscription>("/subscriptions", "POST", {
    plan_id: planIdFor(plan),
    total_count: CYCLES[plan],
    customer_notify: 1,
    notes: { user_id: userId, email },
  });
}

export const fetchSubscription = (id: string) => razorpayApi<RazorpaySubscription>(`/subscriptions/${encodeURIComponent(id)}`, "GET");

export const cancelSubscription = (id: string) =>
  razorpayApi<RazorpaySubscription>(`/subscriptions/${encodeURIComponent(id)}/cancel`, "POST", { cancel_at_cycle_end: 1 });

export function createGiftOrder(email: string) {
  return razorpayApi<{ id: string; amount: number; currency: string }>("/orders", "POST", {
    amount: Number(process.env.RAZORPAY_GIFT_AMOUNT),
    currency: (process.env.RAZORPAY_CURRENCY ?? "USD").trim().toUpperCase(),
    notes: { gift: "1y", email },
  });
}

export const fetchOrder = (id: string) => razorpayApi<{ id: string; status: string; notes?: Record<string, string> | unknown[] }>(`/orders/${encodeURIComponent(id)}`, "GET");

// Razorpay statuses -> the values the rest of the site already understands.
// "authenticated" means the card is saved but nothing has been charged yet.
const STATUS: Record<string, string> = {
  active: "active",
  authenticated: "pending",
  created: "pending",
  pending: "past_due",
  halted: "past_due",
  paused: "paused",
  cancelled: "canceled",
  completed: "canceled",
  expired: "canceled",
};

export function membershipRowFromRazorpay(sub: RazorpaySubscription, userId: string, occurredAt: string): MembershipRow {
  return {
    user_id: userId,
    provider_customer_id: `rzp:${sub.customer_id || sub.id}`,
    provider_subscription_id: sub.id,
    status: STATUS[sub.status] ?? sub.status,
    cancel_at_period_end: !!sub.has_scheduled_changes,
    current_period_end: sub.current_end ? new Date(sub.current_end * 1000).toISOString() : null,
    plan: "strategist",
    last_event_at: occurredAt,
    updated_at: new Date().toISOString(),
  };
}

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

const hmac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

// After a subscription payment the browser hands back payment_id and signature:
// signature = HMAC-SHA256(secret, `${payment_id}|${subscription_id}`).
export function verifySubscriptionPayment(paymentId: string, subscriptionId: string, signature: string, secret: string): boolean {
  if (!paymentId || !subscriptionId || !signature) return false;
  return safeEqualHex(hmac(secret, `${paymentId}|${subscriptionId}`), signature);
}

// One-off orders sign `${order_id}|${payment_id}`.
export function verifyOrderPayment(orderId: string, paymentId: string, signature: string, secret: string): boolean {
  if (!orderId || !paymentId || !signature) return false;
  return safeEqualHex(hmac(secret, `${orderId}|${paymentId}`), signature);
}

// X-Razorpay-Signature = HMAC-SHA256(webhook secret, raw body).
export function verifyRazorpayWebhook(body: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  return safeEqualHex(hmac(secret, body), header);
}
