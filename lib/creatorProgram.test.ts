import { describe, expect, it } from "vitest";
import { MIN_PAYOUT_CENTS, balanceOf, commissionCents, refFromOrder, withinWindow } from "./creatorProgram";

describe("commission", () => {
  it("is 20% of the subscription amount", () => {
    expect(commissionCents(299)).toBe(60); // $2.99 -> $0.60
    expect(commissionCents(2999)).toBe(600); // $29.99 -> $6.00
    expect(commissionCents(0)).toBe(0); // a $0 test purchase earns nothing
  });
  it("takes refunds back out", () => {
    expect(commissionCents(2999, 2999)).toBe(0);
    expect(commissionCents(2999, 1000)).toBe(400);
    expect(commissionCents(299, 500)).toBe(0);
  });
});

describe("first-year window", () => {
  const first = new Date("2026-12-15T10:00:00Z");
  it("always counts the first payment", () => {
    expect(withinWindow(null, first)).toBe(true);
  });
  it("counts the 12th monthly payment but not the 13th", () => {
    expect(withinWindow(first, new Date("2027-11-15T10:00:00Z"))).toBe(true);
    expect(withinWindow(first, new Date("2027-12-15T10:00:00Z"))).toBe(false);
  });
  it("does not count a yearly renewal", () => {
    expect(withinWindow(first, new Date("2027-12-15T10:00:01Z"))).toBe(false);
  });
});

describe("balance", () => {
  it("is earned minus paid, payable from $25", () => {
    expect(balanceOf([1000, 1000], [])).toMatchObject({ earnedCents: 2000, owedCents: 2000, payable: false });
    expect(balanceOf([1500, 1500], [])).toMatchObject({ owedCents: 3000, payable: true });
    expect(balanceOf([3000], [2500])).toMatchObject({ owedCents: 500, payable: false });
    expect(balanceOf([100], [500]).owedCents).toBe(0);
    expect(MIN_PAYOUT_CENTS).toBe(2500);
  });
});

describe("refFromOrder", () => {
  const base = { id: "o1", net_amount: 299 };
  it("reads the link from the order or its subscription", () => {
    expect(refFromOrder({ ...base, metadata: { ref: "rahul" } })).toBe("rahul");
    expect(refFromOrder({ ...base, metadata: {}, subscription: { metadata: { ref: "asha_1" } } })).toBe("asha_1");
  });
  it("ignores anything that is not a valid link name", () => {
    expect(refFromOrder({ ...base, metadata: { ref: "Bad Name!" } })).toBeNull();
    expect(refFromOrder({ ...base, metadata: { ref: 5 } })).toBeNull();
    expect(refFromOrder(base)).toBeNull();
  });
});
