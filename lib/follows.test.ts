import { describe, expect, it } from "vitest";
import { parseFollows, toggleFollow, MAX_FOLLOWS } from "./follows";

describe("follows", () => {
  it("parses safely", () => {
    expect(parseFollows(null)).toEqual([]);
    expect(parseFollows("nonsense")).toEqual([]);
    expect(parseFollows('{"a":1}')).toEqual([]);
    expect(parseFollows('["iran","iran","Bad Slug",5,"red-sea"]')).toEqual(["iran", "red-sea"]);
  });
  it("toggles and caps", () => {
    expect(toggleFollow([], "iran")).toEqual(["iran"]);
    expect(toggleFollow(["iran", "china"], "iran")).toEqual(["china"]);
    const full = Array.from({ length: MAX_FOLLOWS }, (_, i) => `s${i}`);
    const out = toggleFollow(full, "new");
    expect(out).toHaveLength(MAX_FOLLOWS);
    expect(out.at(-1)).toBe("new");
  });
});
