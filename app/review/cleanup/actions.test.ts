import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ email: "chanakya.lab1@gmail.com", sources: [] as { url: string; title: string; domain: string }[], writes: 0 }));
vi.mock("next/cache", () => ({ revalidatePath() {}, updateTag() {}, revalidateTag() {} }));
vi.mock("@/lib/stories", () => ({ resetStoriesMemo() {} }));
vi.mock("@/lib/supabase-user", () => ({ getSessionUser: async () => ({ id: "u", email: h.email }) }));
vi.mock("@/lib/sameStory", () => ({ verdictKey: (t: string) => t, judgeHeadlines: async (_: unknown, t: string[]) => ({ judged: t.length, verdicts: Object.fromEntries(t.map((x) => [x, x.includes("platypus") ? 0 : 1])) }) }));
vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({ from: () => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order", "eq"]) q[m] = () => q;
    q.range = async () => ({ data: [{ slug: "s", headline: "Mongolia", dek: null, sources: h.sources }], error: null });
    q.single = async () => ({ data: { sources: h.sources }, error: null });
    q.update = (v: { sources: typeof h.sources }) => ({ eq: async () => { h.sources = v.sources; h.writes++; return { error: null }; } });
    return q;
  } }),
}));
import { findWrongSources, removeSources, restoreSources } from "./actions";

describe("source cleanup", () => {
  beforeEach(() => {
    h.email = "chanakya.lab1@gmail.com";
    h.writes = 0;
    h.sources = [{ url: "u1", title: "Mongolia enthrones child", domain: "a.com" }, { url: "u2", title: "A platypus nest", domain: "b.com" }];
  });
  it("lists without changing, removes what was ticked, and can put it back", async () => {
    const r = await findWrongSources(0);
    expect(r).toMatchObject({ ok: true, data: { checked: 1, more: false, found: [{ slug: "s", total: 2, wrong: [{ url: "u2" }] }] } });
    expect(h.writes).toBe(0);
    const d = await removeSources("s", ["u2"]);
    expect(h.sources.map((s) => s.url)).toEqual(["u1"]);
    if (d.ok) await restoreSources("s", d.data.removed);
    expect(h.sources.map((s) => s.url)).toEqual(["u1", "u2"]);
  });
  it("never leaves a story with no sources", async () => {
    expect(await removeSources("s", ["u1", "u2"])).toMatchObject({ ok: false });
    expect(h.writes).toBe(0);
  });
  it("refuses anyone but the owner", async () => {
    h.email = "someone@example.com";
    for (const r of [await findWrongSources(0), await removeSources("s", ["u2"]), await restoreSources("s", [])]) expect(r).toMatchObject({ ok: false, error: "Not allowed." });
    expect(h.writes).toBe(0);
  });
});
