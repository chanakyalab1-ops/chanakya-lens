import { afterEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadWatchlistsByEmail } from "./watchlistLoad";

// Once membership is public, only active members get the watchlist digest, and the owner always does.
const OWNER = "chanakya.lab1@gmail.com";
const READER = "reader@example.com";
const MEMBER = "member@example.com";

function fake(): SupabaseClient {
  const users = [
    { id: "u-owner", email: OWNER },
    { id: "u-reader", email: READER },
    { id: "u-member", email: MEMBER },
  ];
  const items = [
    { user_id: "u-owner", kind: "country", slug: "india" },
    { user_id: "u-reader", kind: "country", slug: "china" },
    { user_id: "u-member", kind: "actor", slug: "opec" },
  ];
  const memberships = [{ user_id: "u-member", status: "active", current_period_end: "2099-01-01T00:00:00Z" }];
  return {
    auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } },
    from: (t: string) => ({
      select: () => ({
        in: async (_c: string, ids: string[]) => ({ data: (t === "memberships" ? memberships : items).filter((r) => ids.includes(r.user_id)), error: null }),
      }),
    }),
  } as unknown as SupabaseClient;
}

const prev = process.env.MEMBERSHIP_PUBLIC;
afterEach(() => { process.env.MEMBERSHIP_PUBLIC = prev; });

describe("loadWatchlistsByEmail", () => {
  it("once public: the owner and active members are included, an ordinary reader is not", async () => {
    process.env.MEMBERSHIP_PUBLIC = "true";
    const out = await loadWatchlistsByEmail(fake(), [OWNER, READER, MEMBER]);
    expect([...out.keys()].sort()).toEqual([MEMBER, OWNER].sort());
  });
  it("before it is public: only the owner is included", async () => {
    process.env.MEMBERSHIP_PUBLIC = "false";
    const out = await loadWatchlistsByEmail(fake(), [OWNER, READER, MEMBER]);
    expect([...out.keys()]).toEqual([OWNER]);
  });
});
