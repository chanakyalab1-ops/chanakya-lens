import { afterEach, describe, expect, it, vi } from "vitest";
import { membershipRowFromPolar, polarConfigured, polarProductFor, type PolarSubscription } from "./polar";
import { manageProvider, memberProvider, paymentProvider, paymentsConfigured } from "./payments";

afterEach(() => vi.unstubAllEnvs());

const sub: PolarSubscription = {
  id: "sub_1",
  status: "active",
  modified_at: "2026-12-15T22:54:00Z",
  current_period_end: "2027-01-15T22:54:00Z",
  cancel_at_period_end: false,
  customer_id: "cus_1",
  customer: { id: "cus_1", external_id: "user-1" },
};

describe("membershipRowFromPolar", () => {
  it("maps an active subscription", () => {
    expect(membershipRowFromPolar(sub, "user-1", "2026-12-15T22:54:00Z")).toMatchObject({
      user_id: "user-1",
      provider_customer_id: "polar:cus_1",
      provider_subscription_id: "sub_1",
      status: "active",
      cancel_at_period_end: false,
      current_period_end: "2027-01-15T22:54:00Z",
      plan: "strategist",
    });
  });
  it("keeps access until the period ends when cancelled", () => {
    const r = membershipRowFromPolar({ ...sub, cancel_at_period_end: true }, "user-1", "t");
    expect(r.status).toBe("active");
    expect(r.cancel_at_period_end).toBe(true);
  });
  it("maps the other statuses", () => {
    const st = (s: string) => membershipRowFromPolar({ ...sub, status: s }, "user-1", "t").status;
    expect(st("past_due")).toBe("past_due");
    expect(st("unpaid")).toBe("past_due");
    expect(st("canceled")).toBe("canceled");
    expect(st("incomplete")).toBe("pending");
    expect(st("trialing")).toBe("trialing");
  });
  it("falls back to customer_id when the customer object is missing", () => {
    expect(membershipRowFromPolar({ ...sub, customer: null }, "user-1", "t").provider_customer_id).toBe("polar:cus_1");
  });
});

describe("polar provider", () => {
  it("is open only with a token and a monthly product", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "polar");
    expect(paymentProvider()).toBe("polar");
    expect(paymentsConfigured()).toBe(false);
    vi.stubEnv("POLAR_ACCESS_TOKEN", "x");
    expect(polarConfigured()).toBe(false);
    vi.stubEnv("POLAR_PRODUCT_ID_MONTHLY", " prod_m ");
    expect(polarProductFor("monthly")).toBe("prod_m");
    expect(paymentsConfigured()).toBe(true);
  });
  it("tells whose billing a member has", () => {
    expect(memberProvider("polar:cus_1")).toBe("polar");
    expect(manageProvider("polar:cus_1")).toBe("polar");
    expect(manageProvider("rzp:cus_1")).toBe("razorpay");
    expect(manageProvider("gift:ABC")).toBe("paddle");
    expect(manageProvider("ctm_01abc")).toBe("paddle");
  });
});
