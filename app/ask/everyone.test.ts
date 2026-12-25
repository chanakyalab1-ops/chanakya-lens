import { beforeEach, describe, expect, it, vi } from "vitest";

// The home-page Ask box: sign-in, daily limits, not-covered shortcut, verdict reading and failures.
let user: { id: string; email: string } | null = null;
let access: "allowed" | "locked" | "hidden" = "hidden";
let mineCount = 0;
let allCount = 0;
let askLogError: unknown = null;
const inserted: unknown[] = [];

vi.mock("@/lib/supabase-user", () => ({ getSessionUser: async () => user }));
vi.mock("@/lib/entitlements", () => ({ paidAccess: async () => access }));
vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({
    from: () => ({
      select: () => {
        const result = (n: number) => ({ count: n, error: askLogError });
        return { eq: () => ({ gte: async () => result(mineCount) }), gte: async () => result(allCount) };
      },
      insert: async (row: unknown) => { inserted.push(row); return { error: null }; },
    }),
  }),
}));
const story = {
  slug: "uk-deploys-raf-typhoons-to-defend-saudi-arabia-from-houthis",
  headline: "UK Deploys RAF Typhoons to Defend Saudi Arabia From Houthis",
  dek: "Britain sends Typhoon jets to Saudi Arabia against Houthi attacks.",
  category: "Security",
  body: "The UK will deploy RAF Typhoon jets to defend Saudi Arabia from Houthi attacks.",
  chanakyaAnalysis: "Typhoon jets defend Saudi Arabia against Houthi drones.",
  impactNodes: [],
  offLens: "",
};
vi.mock("@/lib/stories", () => ({ getAllStories: async () => [story], getStoryBySlug: async () => story }));
vi.mock("@/lib/analystDesk", () => ({ listPosts: async () => [] }));

import { askEveryone } from "./everyone";

const gemini = vi.fn();
const reply = (text: string, status = 200) => gemini.mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] }), { status }));
const CLAIM = "The UK sent RAF Typhoon jets to defend Saudi Arabia from the Houthis";

beforeEach(() => {
  user = { id: "u1", email: "reader@example.com" };
  access = "hidden";
  mineCount = 0;
  allCount = 0;
  askLogError = null;
  inserted.length = 0;
  gemini.mockReset();
  vi.stubGlobal("fetch", gemini);
  process.env.GEMINI_API_KEY2 = "test-key";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("askEveryone", () => {
  it("asks a signed-out visitor to sign in and calls no AI", async () => {
    user = null;
    const r = await askEveryone(CLAIM, "check");
    expect(r).toMatchObject({ ok: false, needsLogin: true });
    expect(gemini).not.toHaveBeenCalled();
  });

  it("rejects a question that is too short", async () => {
    expect(await askEveryone("hi")).toMatchObject({ ok: false });
    expect(gemini).not.toHaveBeenCalled();
  });

  it("fact-check: reads the verdict, links the source, strips the id and counts one", async () => {
    reply(`SUPPORTED\nThe UK announced Typhoons for Saudi defence [story-${story.slug}]. Left out: nothing notable`);
    const r = await askEveryone(CLAIM, "check");
    expect(r).toMatchObject({ ok: true, verdict: "SUPPORTED", left: 0 });
    if (r.ok) {
      expect(r.answer).not.toContain("story-");
      expect(r.sources).toEqual([{ title: story.headline, href: `/story/${story.slug}` }]);
    }
    expect(inserted).toEqual([{ user_id: "u1" }]);
    const sent = JSON.parse(gemini.mock.calls[0][1].body);
    expect(JSON.stringify(sent)).toContain("Typhoon");
    expect(gemini.mock.calls[0][1].headers["x-goog-api-key"]).toBe("test-key");
  });

  it("an unreadable verdict line falls back to NOT COVERED rather than guessing", async () => {
    reply("Probably true, I think.");
    expect(await askEveryone(CLAIM, "check")).toMatchObject({ ok: true, verdict: "NOT COVERED" });
  });

  it("a topic we do not cover makes no AI call and is not charged", async () => {
    const r = await askEveryone("What is the price of avocados in Peru this season", "check");
    expect(r).toMatchObject({ ok: true, verdict: "NOT COVERED", left: -1 });
    expect(gemini).not.toHaveBeenCalled();
    expect(inserted).toEqual([]);
  });

  it("non-members get 1 a day: the first works, the second is refused with no AI call", async () => {
    access = "locked";
    reply("Typhoons were sent.");
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: true, left: 0 });
    mineCount = 1;
    gemini.mockClear();
    const r = await askEveryone(CLAIM);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.error).toContain("Lens+ members get more");
    expect(gemini).not.toHaveBeenCalled();
  });

  it("before membership is public nobody is told about Lens+", async () => {
    access = "hidden";
    mineCount = 1;
    const r = await askEveryone(CLAIM);
    if (!r.ok) expect(r.error).not.toContain("Lens+");
    expect(r.ok).toBe(false);
  });

  it("members and the owner get 5 a day", async () => {
    access = "allowed";
    reply("Typhoons were sent.");
    mineCount = 4;
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: true, left: 0 });
    mineCount = 5;
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: false });
  });

  it("stops everyone when the site-wide daily cap is reached", async () => {
    allCount = 150;
    const r = await askEveryone(CLAIM);
    expect(r).toMatchObject({ ok: false });
    expect(gemini).not.toHaveBeenCalled();
  });

  it("gives a plain message and charges nothing when the AI fails", async () => {
    gemini.mockResolvedValue(new Response("API key not valid", { status: 400 }));
    expect(await askEveryone(CLAIM, "check")).toMatchObject({ ok: false, error: "Could not answer right now. Try again." });
    gemini.mockResolvedValue(new Response("{}", { status: 429 }));
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: false });
    gemini.mockRejectedValue(new Error("network"));
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: false });
    reply("");
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: false });
    expect(inserted).toEqual([]);
  });

  it("says it is not set up when no key exists", async () => {
    delete process.env.GEMINI_API_KEY2;
    delete process.env.GEMINI_API_KEY;
    delete process.env.gemini_api_key2;
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: false, error: "Ask the Lens is not set up." });
  });

  it("is not ready, rather than free, when the usage log cannot be read", async () => {
    askLogError = { message: "relation does not exist" };
    expect(await askEveryone(CLAIM)).toMatchObject({ ok: false });
    expect(gemini).not.toHaveBeenCalled();
  });
});
