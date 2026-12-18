import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { isOwnerEmail } from "@/lib/memberAccess";
import { supabaseServer } from "@/lib/supabase-server";

// One-file backup of the data that cannot be recreated. Owner only.
// Streams the file so it can be larger than a normal response, and reads
// every table in pages so the 1,000-row cap never cuts anything short.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TABLES = [
  "stories", "story_drafts", "draft_decisions", "digest_signups", "lens_plus_waitlist",
  "analysts", "analyst_posts", "gift_codes", "memberships",
  "creator_accounts", "referral_orders", "creator_payouts", "creator_outreach",
  "feedback_submissions", "shelf_items", "watchlist_items", "dispatches",
];
const PAGE = 500;

export async function GET() {
  const user = await getSessionUser();
  if (!user || !isOwnerEmail(user.email)) return new NextResponse("Not found", { status: 404 });

  const db = supabaseServer();
  const enc = new TextEncoder();
  const stamp = new Date().toISOString().slice(0, 10);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (s: string) => controller.enqueue(enc.encode(s));
      const counts: Record<string, number | string> = {};
      send(`{"exported_at":${JSON.stringify(new Date().toISOString())},"tables":{`);
      let first = true;
      for (const table of TABLES) {
        send(`${first ? "" : ","}${JSON.stringify(table)}:[`);
        first = false;
        let n = 0;
        let from = 0;
        for (;;) {
          const { data, error } = await db.from(table).select("*").order("created_at", { ascending: true, nullsFirst: true }).range(from, from + PAGE - 1);
          if (error) {
            // Table missing (SQL not run yet) or has no created_at: retry unordered once.
            if (from === 0) {
              const retry = await db.from(table).select("*").range(0, PAGE - 1);
              if (!retry.error && retry.data) {
                for (const row of retry.data) send(`${n++ ? "," : ""}${JSON.stringify(row)}`);
                if (retry.data.length === PAGE) counts[`${table}_warning`] = "only the first 500 rows (no created_at to page by)";
                break;
              }
            }
            counts[`${table}_error`] = error.message;
            break;
          }
          const rows = data ?? [];
          for (const row of rows) send(`${n++ ? "," : ""}${JSON.stringify(row)}`);
          if (rows.length < PAGE) break;
          from += PAGE;
        }
        send("]");
        counts[table] = n;
      }
      send(`},"row_counts":${JSON.stringify(counts)}}`);
      controller.close();
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="chanakya-lens-backup-${stamp}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
