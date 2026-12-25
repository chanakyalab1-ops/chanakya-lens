import { beforeEach, describe, expect, it, vi } from "vitest";

// The gate in front of /admin and /review: owner passes, everyone else goes to the login page.
let email: string | null = null;
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: email ? { email } : null } }) } }),
}));

import { NextRequest } from "next/server";
import { updateSession } from "./supabase-middleware";

const go = (path: string) => updateSession(new NextRequest(`http://localhost${path}`));

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://x";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "k";
  email = null;
});

describe("admin and review gate", () => {
  for (const path of ["/admin", "/admin/push", "/review", "/review/duplicates"]) {
    it(`signed out: ${path} goes to the login page`, async () => {
      const res = await go(path);
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/review/login");
    });
    it(`ordinary account: ${path} goes to the login page`, async () => {
      email = "reader@example.com";
      const res = await go(path);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/review/login");
    });
  }
  it("the owner gets in", async () => {
    email = "chanakya.lab1@gmail.com";
    const res = await go("/admin");
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });
});
