import { beforeEach, describe, expect, it, vi } from "vitest";
import { Webhook } from "standardwebhooks";

// Sends real signed Polar-shaped events to the webhook route, with an in-memory
// database, to see what the route does with each: saved, skipped, ignored, rejected.
type Row = Record<string, unknown>;
const memberships = new Map<string, Row>();
const events: Row[] = [];
const referral = new Map<string, Row>();
const welcome = vi.fn();
const alerts = vi.fn();

vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({
    auth: { admin: { listUsers: async () => ({ data: { users: [{ id: "u-email", email: "buyer@example.com" }] }, error: null }) } },
    from: (table: string) => ({
      select: () => ({
        eq: (col: string, val: string) => ({
          maybeSingle: async () => {
            if (table === "memberships") {
              const hit = [...memberships.values()].find((r) => r[col] === val);
              return { data: hit ?? null };
            }
            if (table === "referral_orders") return { data: referral.get(val) ?? null };
            return { data: null };
          },
        }),
      }),
      upsert: async (row: Row) => {
        memberships.set(row.user_id as string, row);
        return { error: null };
      },
      insert: async (row: Row) => {
        if (table === "payment_events") events.push(row);
        return { error: null };
      },
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
  }),
}));
vi.mock("@/lib/welcomeSend", () => ({ sendWelcomeEmail: (...a: unknown[]) => welcome(...a) }));
vi.mock("@/lib/alerts", () => ({ sendAlert: (...a: unknown[]) => alerts(...a) }));

import { POST } from "./route";

const SECRET = "whsec_" + Buffer.from("test-secret-test-secret-1234").toString("base64");
let n = 0;

function sub(over: Record<string, unknown> = {}) {
  return {
    id: "sub_1",
    status: "active",
    modified_at: new Date(Date.UTC(2026, 0, 1, 0, 0, ++n)).toISOString(),
    current_period_end: "2026-02-01T00:00:00Z",
    cancel_at_period_end: false,
    customer_id: "cus_1",
    customer: { id: "cus_1", external_id: "u1", email: "buyer@example.com" },
    ...over,
  };
}

async function send(type: string, data: unknown, secret = SECRET) {
  const body = JSON.stringify({ type, timestamp: new Date().toISOString(), data });
  const id = `msg_${++n}`;
  const ts = new Date();
  const signature = new Webhook(SECRET).sign(id, ts, body);
  const req = new Request("http://x/api/webhook/polar", {
    method: "POST",
    headers: { "webhook-id": id, "webhook-timestamp": String(Math.floor(ts.getTime() / 1000)), "webhook-signature": secret === SECRET ? signature : "v1,bad" },
    body,
  });
  return POST(req);
}

beforeEach(() => {
  memberships.clear();
  events.length = 0;
  referral.clear();
  welcome.mockReset();
  alerts.mockReset();
  process.env.POLAR_WEBHOOK_SECRET = SECRET;
});

describe("polar webhook route", () => {
  it("a purchase makes a member, sends one welcome and is logged as saved", async () => {
    const res = await send("subscription.active", sub());
    expect(res.status).toBe(202);
    expect(memberships.get("u1")).toMatchObject({ status: "active", provider_subscription_id: "sub_1", plan: "strategist" });
    expect(welcome).toHaveBeenCalledTimes(1);
    expect(events.at(-1)).toMatchObject({ type: "subscription.active", outcome: "saved" });
  });

  it("subscription.created before payment is skipped, then active makes the member", async () => {
    await send("subscription.created", sub({ status: "incomplete" }));
    expect(memberships.size).toBe(0);
    expect(events.at(-1)).toMatchObject({ outcome: "skipped" });
    await send("subscription.active", sub());
    expect(memberships.get("u1")?.status).toBe("active");
  });

  it("cancelling keeps access to the period end", async () => {
    await send("subscription.active", sub());
    await send("subscription.canceled", sub({ status: "active", cancel_at_period_end: true }));
    expect(memberships.get("u1")).toMatchObject({ status: "active", cancel_at_period_end: true });
  });

  it("revoked (refund or end) removes access", async () => {
    await send("subscription.active", sub());
    await send("subscription.revoked", sub({ status: "canceled" }));
    expect(memberships.get("u1")?.status).toBe("canceled");
  });

  it("finds the account by email when Polar sends no external id", async () => {
    await send("subscription.active", sub({ customer: { id: "cus_1", external_id: null, email: "Buyer@Example.com" } }));
    expect(memberships.get("u-email")?.status).toBe("active");
  });

  it("an event with no way to find the buyer fails, is logged and alerts", async () => {
    const res = await send("subscription.active", sub({ customer: { id: "cus_1", external_id: null, email: "nobody@else.com" } }));
    expect(res.status).toBe(500);
    expect(events.at(-1)).toMatchObject({ outcome: "failed" });
    expect(alerts).toHaveBeenCalled();
  });

  it("order and refund events are accepted without touching memberships", async () => {
    expect((await send("order.paid", { id: "o1", net_amount: 299, created_at: new Date().toISOString() })).status).toBe(202);
    expect((await send("order.refunded", { id: "o1", refunded_amount: 299 })).status).toBe(202);
    expect(memberships.size).toBe(0);
    expect(events.map((e) => e.outcome)).toEqual(["saved", "saved"]);
  });

  it("a type the route does not use is acknowledged and logged as ignored", async () => {
    expect((await send("product.updated", { id: "p1" })).status).toBe(202);
    expect(events.at(-1)).toMatchObject({ type: "product.updated", outcome: "ignored" });
  });

  it("a bad signature is refused and logged as rejected", async () => {
    const res = await send("subscription.active", sub(), "wrong");
    expect(res.status).toBe(403);
    expect(memberships.size).toBe(0);
    expect(events.at(-1)).toMatchObject({ outcome: "rejected" });
  });

  it("is switched off without a secret", async () => {
    delete process.env.POLAR_WEBHOOK_SECRET;
    expect((await send("subscription.active", sub())).status).toBe(503);
  });
});
