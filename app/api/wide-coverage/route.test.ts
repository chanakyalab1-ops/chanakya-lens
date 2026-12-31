import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], saved: [] as Record<string, unknown>[], found: [] as { title: string; domain: string }[] }));
vi.mock("next/cache", () => ({ revalidatePath() {}, revalidateTag() {} }));
vi.mock("@/lib/alerts", () => ({ sendAlert: async () => {} }));
vi.mock("@/lib/wideCoverage", () => ({
  findCoverage: async () => ({ found: new Map([["s", h.found.map((f) => ({ ...f, url: `https://${f.domain}`, summary: "", match: 0.5 }))]]), files: 1, articles: 9 }),
  loadCountries: async () => new Map(["a.x", "b.x", "c.x"].map((d) => [d, "Germany"])),
}));
vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({ from: () => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "gte", "order"]) q[m] = () => q;
    q.limit = async () => ({ data: h.rows, error: null });
    q.update = (v: Record<string, unknown>) => ({ eq: async () => { h.saved.push(v); return { error: null }; } });
    return q;
  } }),
}));
import { GET } from "./route";

const run = async () => (await GET(new NextRequest("http://x", { headers: { authorization: "Bearer c" } }))).json();
const words = { de: { names: ["Leverkusen"], words: ["Einsturz"] } };
// Answers both questions the route asks: words in other languages, and "same story?".
const answer = (different: number[]) =>
  vi.fn(async (_: string, init: { body: string }) => Response.json({ content: [{ type: "text", text: JSON.stringify(JSON.parse(init.body).system.includes("other languages") ? words : { different }) }] }));
type Cov = { outlets: number; items: { domain: string }[]; verdicts: Record<string, number>; terms?: unknown };

describe("wide coverage", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "c"); vi.stubEnv("ANTHROPIC_API_KEY", "k");
    h.saved.length = 0;
    h.rows = [{ slug: "s", headline: "German collapse", dek: null, sources: [], coverage: null }];
    h.found = [["Blast one", "a.x"], ["Blast two", "b.x"], ["Blast three", "c.x"], ["Roof in Pakistan", "d.x"]].map(([title, domain]) => ({ title, domain }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("shows only confirmed headlines, and does not pay to judge them twice", async () => {
    const f = answer([4]);
    vi.stubGlobal("fetch", f);
    expect(await run()).toMatchObject({ judged: 4, updated: 1 });
    const cov = h.saved[0].coverage as Cov;
    expect(cov.items.map((i) => i.domain)).toEqual(expect.arrayContaining(["a.x", "b.x", "c.x"]));
    expect(cov.outlets).toBe(3);
    h.rows[0].coverage = cov;
    expect(await run()).toMatchObject({ judged: 0, updated: 0 });
    expect(f).toHaveBeenCalledTimes(2); // one for the words, one for the check
    expect(h.saved).toHaveLength(1);
  });
  it("asks for the words once, even for a story nobody else ran", async () => {
    const f = answer([]);
    vi.stubGlobal("fetch", f);
    h.found = [];
    await run();
    expect(h.saved[0].coverage).toMatchObject({ outlets: 0, items: [], terms: words });
    h.rows[0].coverage = h.saved[0].coverage;
    await run();
    expect(f).toHaveBeenCalledTimes(1);
    expect(h.saved).toHaveLength(1);
  });
  it("replaces a bigger list saved before headlines were checked", async () => {
    vi.stubGlobal("fetch", answer([4]));
    h.rows[0].coverage = { outlets: 4, reports: 4, countries: {}, items: [{}], at: "" };
    expect(await run()).toMatchObject({ updated: 1 });
    expect((h.saved[0].coverage as Cov).outlets).toBe(3);
  });
  it("takes an old list down when too little of it was right", async () => {
    vi.stubGlobal("fetch", answer([2, 3, 4]));
    h.rows[0].coverage = { outlets: 4, reports: 4, countries: { Pakistan: 4 }, items: [{}], at: "" };
    await run();
    expect(h.saved[0]).toMatchObject({ coverage: { outlets: 0, items: [] }, off_lens_countries: {} });
  });
  it("adds nothing, and keeps what is there, when the check is down", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
    expect(await run()).toMatchObject({ judged: 0, updated: 0 });
    expect(h.saved).toEqual([]);
  });
});
