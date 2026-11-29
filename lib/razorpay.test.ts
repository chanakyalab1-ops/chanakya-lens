import { createHmac } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSubscription, membershipRowFromRazorpay, noteOf, razorpayConfigured, verifyOrderPayment, verifyRazorpayWebhook, verifySubscriptionPayment } from "./razorpay";
import { memberProvider, paymentProvider, paymentsConfigured } from "./payments";

const sign = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("hex");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("signatures", () => {
  it("accepts a real subscription payment signature and rejects tampering", () => {
    const sig = sign("sek", "pay_1|sub_1");
    expect(verifySubscriptionPayment("pay_1", "sub_1", sig, "sek")).toBe(true);
    expect(verifySubscriptionPayment("pay_2", "sub_1", sig, "sek")).toBe(false);
    expect(verifySubscriptionPayment("pay_1", "sub_1", sig, "other")).toBe(false);
    expect(verifySubscriptionPayment("pay_1", "sub_1", "", "sek")).toBe(false);
    expect(verifySubscriptionPayment("pay_1", "sub_1", "zz", "sek")).toBe(false);
  });
  it("signs orders as order|payment", () => {
    const sig = sign("sek", "order_1|pay_1");
    expect(verifyOrderPayment("order_1", "pay_1", sig, "sek")).toBe(true);
    expect(verifyOrderPayment("pay_1", "order_1", sig, "sek")).toBe(false);
  });
  it("verifies webhooks over the raw body", () => {
    const body = '{"event":"subscription.activated"}';
    expect(verifyRazorpayWebhook(body, sign("wh", body), "wh")).toBe(true);
    expect(verifyRazorpayWebhook(body + " ", sign("wh", body), "wh")).toBe(false);
    expect(verifyRazorpayWebhook(body, null, "wh")).toBe(false);
    expect(verifyRazorpayWebhook(body, sign("wh", body), "")).toBe(false);
  });
});

describe("membership row", () => {
  const base = { id: "sub_9", customer_id: "cust_1", status: "active", current_end: 1_800_000_000, notes: { user_id: "u1" } };
  it("maps an active subscription", () => {
    const r = membershipRowFromRazorpay(base, "u1", "2026-01-01T00:00:00Z");
    expect(r).toMatchObject({ user_id: "u1", provider_customer_id: "rzp:cust_1", provider_subscription_id: "sub_9", status: "active", cancel_at_period_end: false });
    expect(r.current_period_end).toBe(new Date(1_800_000_000 * 1000).toISOString());
  });
  it("falls back to the subscription id when there is no customer", () => {
    expect(membershipRowFromRazorpay({ ...base, customer_id: null }, "u1", "t").provider_customer_id).toBe("rzp:sub_9");
  });
  it("maps statuses to the ones the site understands", () => {
    const st = (s: string) => membershipRowFromRazorpay({ ...base, status: s }, "u1", "t").status;
    expect(st("halted")).toBe("past_due");
    expect(st("cancelled")).toBe("canceled");
    expect(st("completed")).toBe("canceled");
    expect(st("authenticated")).toBe("pending");
  });
  it("flags a scheduled cancellation", () => {
    expect(membershipRowFromRazorpay({ ...base, has_scheduled_changes: true }, "u1", "t").cancel_at_period_end).toBe(true);
  });
});

describe("noteOf", () => {
  it("reads notes and tolerates the empty-array shape", () => {
    expect(noteOf({ user_id: "u1" }, "user_id")).toBe("u1");
    expect(noteOf([], "user_id")).toBeUndefined();
    expect(noteOf(null, "user_id")).toBeUndefined();
  });
});

describe("api calls", () => {
  it("creates a subscription with Basic auth and the user in notes", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_abc");
    vi.stubEnv("RAZORPAY_KEY_SECRET", " shh ");
    vi.stubEnv("RAZORPAY_PLAN_ID_MONTHLY", "plan_m");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: "sub_1", status: "created" }) });
    vi.stubGlobal("fetch", fetchMock);
    const sub = await createSubscription("monthly", "u1", "a@b.co");
    expect(sub.id).toBe("sub_1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.razorpay.com/v1/subscriptions");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("rzp_test_abc:shh").toString("base64")}`);
    expect(JSON.parse(init.body)).toMatchObject({ plan_id: "plan_m", total_count: 120, notes: { user_id: "u1", email: "a@b.co" } });
  });
  it("surfaces Razorpay's error text", async () => {
    vi.stubEnv("RAZORPAY_KEY_ID", "k");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "s");
    vi.stubEnv("RAZORPAY_PLAN_ID_MONTHLY", "plan_m");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { description: "Currency not supported" } }) }));
    await expect(createSubscription("monthly", "u1", "a@b.co")).rejects.toThrow("Currency not supported");
  });
});

describe("provider switch", () => {
  it("defaults to Paddle and switches with the env var", () => {
    expect(paymentProvider()).toBe("paddle");
    vi.stubEnv("PAYMENT_PROVIDER", " Razorpay ");
    expect(paymentProvider()).toBe("razorpay");
  });
  it("needs keys and a plan before Razorpay counts as open", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "razorpay");
    expect(paymentsConfigured()).toBe(false);
    vi.stubEnv("RAZORPAY_KEY_ID", "k");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "s");
    expect(razorpayConfigured()).toBe(false);
    vi.stubEnv("RAZORPAY_PLAN_ID_MONTHLY", "plan_m");
    expect(paymentsConfigured()).toBe(true);
  });
  it("tells whose billing a member has", () => {
    expect(memberProvider("rzp:cust_1")).toBe("razorpay");
    expect(memberProvider("gift:ABC")).toBe("gift");
    expect(memberProvider("ctm_01abc")).toBe("paddle");
  });
});
