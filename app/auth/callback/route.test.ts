import { beforeEach, describe, expect, it, vi } from "vitest";

// The emailed link (sign-in, confirm, reset password) lands here.
let exchange: (code: string) => Promise<{ error: unknown }> = async () => ({ error: null });
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { exchangeCodeForSession: (c: string) => exchange(c) } }) }));

import { NextRequest } from "next/server";
import { GET } from "./route";

const hit = (qs: string) => GET(new NextRequest(`https://chanakyalens.com/auth/callback${qs}`));
const to = (res: Response) => new URL(res.headers.get("location")!);

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://x";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "k";
  exchange = async () => ({ error: null });
});

describe("auth callback", () => {
  it("a good reset link goes on to the reset page", async () => {
    const u = to(await hit("?code=abc&next=/account/reset"));
    expect(u.origin + u.pathname).toBe("https://chanakyalens.com/account/reset");
  });
  it("defaults to the account page", async () => {
    expect(to(await hit("?code=abc")).pathname).toBe("/account");
  });
  it("an expired or used link ends on the login page with an error flag", async () => {
    exchange = async () => ({ error: new Error("expired") });
    const u = to(await hit("?code=old&next=/account/reset"));
    expect(u.pathname).toBe("/account/login");
    expect(u.searchParams.get("error")).toBe("auth");
  });
  it("no code at all ends on the login page", async () => {
    expect(to(await hit("?next=/account/reset")).pathname).toBe("/account/login");
  });
  it("never redirects off the site", async () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "@evil.com"]) {
      const u = to(await hit(`?code=abc&next=${encodeURIComponent(bad)}`));
      expect(u.origin).toBe("https://chanakyalens.com");
      expect(u.pathname).toBe("/account");
    }
  });
});
