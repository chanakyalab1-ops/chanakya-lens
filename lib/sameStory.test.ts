import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { judgeHeadlines, keepSameStory, verdictKey } from "./sameStory";

const story = { headline: "Germany building collapse" };
const reply = (text: string) => Response.json({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text }] });
const sig = AbortSignal.timeout(5000);

describe("same-story check", () => {
  beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", "k"));
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("judges a reprint once and remembers earlier verdicts", async () => {
    const f = vi.fn().mockResolvedValue(reply('{"different":[2]}'));
    vi.stubGlobal("fetch", f);
    const known = { [verdictKey("Old one")]: 0 as const };
    const r = await judgeHeadlines(story, ["Blast in Germany | A News", "Blast in Germany - B News", "Roof falls in Pakistan", "Old one"], known, sig);
    const sent = JSON.parse(f.mock.calls[0][1].body).messages[0].content;
    expect(sent).toContain("2. Roof falls in Pakistan");
    expect(sent).not.toContain("3.");
    expect(sent).not.toContain("Old one");
    expect(r).toMatchObject({ judged: 2, verdicts: { [verdictKey("Blast in Germany")]: 1, [verdictKey("Roof falls in Pakistan")]: 0, [verdictKey("Old one")]: 0 } });
    await judgeHeadlines(story, ["Old one"], known, sig);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it.each(["sorry", '{"different":[9]}', '{"different":"none"}'])("does not guess from a bad answer: %s", async (text) => {
    vi.stubGlobal("fetch", async () => reply(text));
    const r = await judgeHeadlines(story, ["A b c"], {}, sig);
    expect(r.verdicts).toEqual({});
    expect(r.error).toBeTruthy();
  });
  it("drops wrong articles from a group, never the lead", async () => {
    vi.stubGlobal("fetch", async () => reply('{"different":[1]}'));
    const g = [{ title: "Germany building collapse" }, { title: "Roof falls in Pakistan" }, { title: "German police suspect blast" }];
    expect(await keepSameStory(g, sig)).toEqual({ kept: [g[0], g[2]], dropped: [g[1]] });
  });
  it("leaves the group alone when the check cannot run", async () => {
    vi.stubGlobal("fetch", async () => new Response("busy", { status: 529 }));
    const g = [{ title: "One" }, { title: "Two" }];
    const r = await keepSameStory(g, sig);
    expect(r.kept).toEqual(g);
    expect(r.error).toContain("529");
  });
});
