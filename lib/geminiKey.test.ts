import { describe, expect, it } from "vitest";
import { geminiKey } from "./geminiKey";

describe("geminiKey", () => {
  it("prefers the newer key, in either capitalisation, and falls back", () => {
    expect(geminiKey({ GEMINI_API_KEY: "old", GEMINI_API_KEY2: "new" })).toBe("new");
    expect(geminiKey({ GEMINI_API_KEY: "old", gemini_api_key2: "new" })).toBe("new");
    expect(geminiKey({ GEMINI_API_KEY: "old" })).toBe("old");
    expect(geminiKey({ GEMINI_API_KEY2: "" , GEMINI_API_KEY: "old" })).toBe("old");
    expect(geminiKey({})).toBeUndefined();
  });
});
