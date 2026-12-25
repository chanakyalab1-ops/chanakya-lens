import { beforeEach, describe, expect, it, vi } from "vitest";

// Starting a purchase: the buyer's account id must travel to Polar, or the webhook cannot find them.
let user: { id: string; email: string | null } | null = null;
let member = false;
const create = vi.fn();
vi.mock("@/lib/supabase-user", () => ({ getSessionUser: async () => user }));
vi.mock("@/lib/membership", () => ({ getMembership: async () => null, isActiveMember: () => member }));
vi.mock("@/lib/polar", () => ({
  polarClient: () => ({ checkouts: { create } }),
  polarProductFor: (p: string) => (p === "yearly" ? "prod_year" : "prod_month"),
}));

import { GET } from "./route";

const hit = (qs: string, cookie = "") => GET(new Request(`https://chanakyalens.com/checkout${qs}`, { headers: cookie ? { cookie } : {} }));

beforeEach(() => {
  user = { id: "u1", email: "buyer@example.com" };
  member = false;
  create.mockReset();
  create.mockResolvedValue({ url: "https://polar.sh/checkout/abc" });
});

describe("/checkout", () => {
  it("sends a signed-out visitor to log in first", async () => {
    user = null;
    const res = await hit("?plan=monthly");
    expect(res.headers.get("location")).toBe("https://chanakyalens.com/account/login");
    expect(create).not.toHaveBeenCalled();
  });
  it("passes the account id and email to Polar and redirects to its page", async () => {
    const res = await hit("?plan=monthly");
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ products: ["prod_month"], external_customer_id: "u1", customer_email: "buyer@example.com", success_url: "https://chanakyalens.com/account?membership=success" }));
    expect(res.headers.get("location")).toBe("https://polar.sh/checkout/abc");
  });
  it("the yearly plan uses the yearly product", async () => {
    await hit("?plan=yearly");
    expect(create.mock.calls[0][0].products).toEqual(["prod_year"]);
  });
  it("someone already a member is sent to their account, not charged again", async () => {
    member = true;
    const res = await hit("?plan=monthly");
    expect(res.headers.get("location")).toBe("https://chanakyalens.com/account");
    expect(create).not.toHaveBeenCalled();
  });
  it("an unknown plan or product is refused", async () => {
    expect((await hit("?plan=lifetime")).status).toBe(400);
    expect((await hit("?products=prod_sneaky")).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
  it("a creator link is carried along so the sale is credited", async () => {
    await hit("?plan=monthly", "cl_ref=creator1");
    expect(create.mock.calls[0][0].metadata).toEqual({ ref: "creator1" });
    await hit("?plan=monthly");
    expect(create.mock.calls[1][0].metadata).toBeUndefined();
  });
  it("a Polar failure gives a plain error, not a crash", async () => {
    create.mockRejectedValue(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await hit("?plan=monthly")).status).toBe(500);
  });
});
