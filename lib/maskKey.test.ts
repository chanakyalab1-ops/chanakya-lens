import { describe, expect, it } from "vitest";
import { maskKey } from "./maskKey";

describe("maskKey", () => {
  it("says not set", () => expect(maskKey(undefined)).toBe("not set"));
  it("shows only the last 4 characters", () => {
    const k = "AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345";
    const m = maskKey(k);
    expect(m).toContain("2345");
    expect(m).not.toContain("AIza");
    expect(m).not.toContain("ABCDEFGH");
  });
  it("shows nothing for a short value", () => expect(maskKey("abc12345")).not.toContain("2345"));
});
