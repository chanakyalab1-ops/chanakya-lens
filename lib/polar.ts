import { createPolar } from "@polar-sh/sdk/2026-10";
import type { MembershipRow } from "./paddle";

// Polar (merchant of record). Server-only: reads secrets from the environment.
//   POLAR_ACCESS_TOKEN    organization access token (Vercel env, never in code)
//   POLAR_WEBHOOK_SECRET  signing secret of the webhook endpoint
//   POLAR_SERVER          "production" (default) or "sandbox"
let client: ReturnType<typeof createPolar> | null = null;

export function polarClient() {
  if (client) return client;
  const accessToken = process.env.POLAR_ACCESS_TOKEN;
  if (!accessToken) throw new Error("Missing POLAR_ACCESS_TOKEN env var.");
  client = createPolar({ accessToken, environment: process.env.POLAR_SERVER === "sandbox" ? "sandbox" : "production" });
  return client;
}

// Plans are created in the Polar dashboard; their ids are not secret.
//   POLAR_PRODUCT_ID_MONTHLY   the Lens+ monthly product
//   POLAR_PRODUCT_ID_YEARLY    optional yearly product
export function polarProductFor(plan: "monthly" | "yearly"): string {
  return (plan === "yearly" ? process.env.POLAR_PRODUCT_ID_YEARLY : process.env.POLAR_PRODUCT_ID_MONTHLY)?.trim() ?? "";
}

export function polarConfigured(): boolean {
  return !!process.env.POLAR_ACCESS_TOKEN && !!polarProductFor("monthly");
}

export type PolarSubscription = {
  id: string;
  status: string;
  modified_at?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  customer_id: string;
  customer?: { id?: string; external_id?: string | null; email?: string | null } | null;
};

// Polar statuses -> the values the rest of the site already understands.
// "incomplete" means the first payment has not gone through yet.
const STATUS: Record<string, string> = {
  active: "active",
  trialing: "trialing",
  past_due: "past_due",
  unpaid: "past_due",
  paused: "paused",
  canceled: "canceled",
  incomplete_expired: "canceled",
  incomplete: "pending",
};

export function membershipRowFromPolar(sub: PolarSubscription, userId: string, occurredAt: string): MembershipRow {
  return {
    user_id: userId,
    provider_customer_id: `polar:${sub.customer?.id ?? sub.customer_id}`,
    provider_subscription_id: sub.id,
    status: STATUS[sub.status] ?? sub.status,
    cancel_at_period_end: !!sub.cancel_at_period_end,
    current_period_end: sub.current_period_end ?? null,
    plan: "strategist",
    last_event_at: occurredAt,
    updated_at: new Date().toISOString(),
  };
}
