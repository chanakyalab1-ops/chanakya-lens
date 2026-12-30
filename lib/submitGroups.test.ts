import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const rows = ["a", "b", "c"].map((id) => ({ id, url: `https://${id}.com/1`, title: `Story ${id}`, source_country: null, domain: `${id}.com`, seen_date: "2026-12-30T00:00:00Z", tone: 0, query_tag: "rss", summary: "s" }));
const saved: Record<string, unknown>[] = [];
vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({
    from: () => {
      let ids: string[] | null = null;
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => void) => ok({ data: ids ? rows.filter((r) => ids!.includes(r.id)) : [], error: null }) };
      for (const m of ["select", "eq", "gte", "order", "limit", "update", "upsert"]) q[m] = () => q;
      q.in = (_: string, v: string[]) => { ids = v; return q; };
      q.insert = (v: Record<string, unknown>) => { saved.push(v); return Promise.resolve({ error: null }); };
      return q;
    },
  }),
}));
import { submitGroups } from "./auto-generate";

type Sent = { requests: { custom_id: string; params: { model: string; system: string; tools?: { max_uses?: number }[] } }[] };
describe("submitGroups", () => {
  let sent: Sent | null = null;
  beforeEach(() => {
    sent = null;
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubGlobal("fetch", async (u: string, o?: { body?: string }) => {
      if (u.includes("anthropic.com")) { sent = JSON.parse(o!.body!); return Response.json({ id: "batch1" }); }
      return new Response("", { status: 404 });
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("keeps the brief mark on the right story when an earlier one has gone", async () => {
    vi.stubEnv("DRAFT_MODE", "research");
    await submitGroups([["gone"], ["a"], ["b"]], { briefs: [false, false, true] });
    expect(sent!.requests.map((r) => r.custom_id)).toEqual(["group-0", "group-1-brief"]);
    expect(sent!.requests[1].params.system).toContain("short news briefs");
    expect(sent!.requests[1].params.tools![0].max_uses).toBe(1);
    expect(sent!.requests[0].params.tools![0].max_uses).toBe(3);
    expect(saved.at(-1)!.candidate_groups).toEqual([["a"], ["b"]]);
  });
  it("never writes briefs, and keeps the old model, while the new setup is off", async () => {
    await submitGroups([["a"]], { briefs: [true] });
    expect(sent!.requests[0].custom_id).toBe("group-0");
    expect(sent!.requests[0].params.model).toBe("claude-haiku-4-5-20251001");
  });
});
