import { beforeEach, describe, expect, it, vi } from "vitest";

// Every owner-only download and page must refuse signed-out readers and ordinary accounts.
let who: { id: string; email: string } | null = null;
vi.mock("@/lib/supabase-user", () => ({ getSessionUser: async () => who }));
vi.mock("@/lib/supabase-server", () => ({
  supabaseServer: () => ({ from: () => ({ select: () => ({ range: async () => ({ data: [], error: null }), order: () => ({ range: async () => ({ data: [], error: null }) }) }) }) }),
}));

import { GET as backup } from "./backup/route";
import { GET as creators } from "./creators/route";
import { GET as groups } from "./groups/route";
import { GET as waitlist } from "./waitlist/route";
import { GET as modelTest } from "./model-test/route";
import { GET as geminiCheck } from "./gemini-check/route";
import { GET as storyCheck } from "./story-check/route";
import { NextRequest } from "next/server";

const routes: [string, (req: Request) => Promise<Response>][] = [
  ["backup", () => backup()],
  ["creators", (r) => creators(r)],
  ["groups", () => groups()],
  ["waitlist", () => waitlist()],
  ["gemini-check", () => geminiCheck()],
  ["story-check", () => storyCheck()],
  ["model-test", () => modelTest(new NextRequest("http://x/api/admin/model-test"))],
];
const req = new Request("http://x/api/admin/x");

describe("admin downloads are owner only", () => {
  beforeEach(() => { who = null; });
  for (const [name, call] of routes) {
    it(`${name}: signed out gets 404`, async () => {
      expect((await call(req)).status).toBe(404);
    });
    it(`${name}: an ordinary account gets 404`, async () => {
      who = { id: "u2", email: "someone@example.com" };
      expect((await call(req)).status).toBe(404);
    });
    it(`${name}: a look-alike address gets 404`, async () => {
      who = { id: "u3", email: "chanakya.lab1@gmail.com.evil.com" };
      expect((await call(req)).status).toBe(404);
    });
  }
});
