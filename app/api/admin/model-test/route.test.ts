import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const row = { slug: "s1", category: "Political", status: null, headline: "Live headline", dek: "d", body: "live body", impact_nodes: [], chanakya_analysis: null, off_lens: null, subject_countries: [], articles: [{ candidate_id: "c1" }] };
const tables: Record<string, unknown[]> = {
  story_drafts: [row],
  story_candidates: [{ id: "c1", url: "https://good.com/a", title: "Port reopens", source_country: null, domain: "good.com", summary: null }],
  stories: [{ slug: "s1", headline: "Port reopens", dek: null, created_at: "2026-12-01T00:00:00Z" }],
};
vi.mock("@/lib/supabase-user", () => ({ getSessionUser: async () => ({ id: "o", email: "chanakya.lab1@gmail.com" }) }));
vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({
    from: (t: string) => {
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => void) => ok({ data: tables[t], error: null }) };
      for (const m of ["select", "not", "order", "limit", "in", "gte"]) q[m] = () => q;
      return q;
    },
  }),
}));
import { GET } from "./route";

const draft = { headline: "New headline", dek: "d", body: "new body", category: "Political", readTime: "3 min", statusTag: null, impactNodes: [], chanakyaAnalysis: null, offLens: null, subjectCountries: [] };

describe("research-first test page", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("researches first, caps the searches, and shows the cost", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "x");
    vi.stubEnv("GEMINI_API_KEY2", "x");
    let sent: { model: string; tools: { max_uses: number }[]; messages: { content: string }[] } | null = null;
    vi.stubGlobal("fetch", async (u: string, o?: { body?: string }) => {
      if (u.includes("generativelanguage.googleapis.com")) return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ claims: [{ claim: "The port reopened", status: "supported", source: "good.com", evidence: "Officials said the port had reopened after a two-day closure" }, { claim: "Ten ships left", status: "unsupported", source: null, evidence: null }] }) }] } }] });
      if (u.includes("api.anthropic.com")) {
        const body = JSON.parse(o!.body!);
        sent = body;
        const json = JSON.stringify(draft);
        // Thinking first, then an answer that citations split in two.
        return Response.json({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text: json.slice(0, 40) }, { type: "text", text: json.slice(40) }], usage: { input_tokens: 40000, output_tokens: 2000, server_tool_use: { web_search_requests: 2 } } });
      }
      if (u.includes("gdeltproject")) return Response.json({ articles: [] });
      if (u.endsWith("robots.txt")) return new Response("", { status: 404 });
      return new Response(`<article>${Array(12).fill(0).map((_, i) => `<p>${i} Officials said the port had reopened after a two-day closure caused by the storm.</p>`).join("")}</article>`, { headers: { "content-type": "text/html" } });
    });
    const html = await (await GET(new NextRequest("http://x/api/admin/model-test?engine=haiku&searches=2&n=1"))).text();
    expect(sent!.model).toBe("claude-haiku-5-5");
    expect(sent!.tools[0].max_uses).toBe(2);
    expect(sent!.messages[0].content).toContain("the port had reopened");
    expect(html).toContain("New headline");
    expect(html).toContain("2 searches, 2.5 cents");
    expect(html).toContain("Read: good.com");
    expect(html).toContain("matches sources 50/100, 1 of 2 claims supported");
    expect(html).toContain("Not in the articles we read: Ten ships left");
    // The story being re-drafted must not be fed to itself as background.
    expect(html).toContain("Our earlier stories: 0");
  });
});
