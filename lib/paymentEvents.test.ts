import { describe, expect, it } from "vitest";
import { eventRow } from "./paymentEvents";

describe("eventRow", () => {
  it("trims long text and defaults the provider", () => {
    const r = eventRow("subscription.active", "saved", "x".repeat(500));
    expect(r.note).toHaveLength(300);
    expect(r.provider).toBe("polar");
    expect(eventRow("order.paid", "ignored").note).toBeNull();
  });
});
