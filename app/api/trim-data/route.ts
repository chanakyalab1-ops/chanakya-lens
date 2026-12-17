import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendAlert } from "@/lib/alerts";

// Daily housekeeping: drops raw candidate articles older than three weeks that no
// draft uses, so the database stays small. Needs supabase/trim-candidates.sql.
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

  let removed = 0;
  // Each call removes up to 20,000 rows; a few rounds clear any backlog.
  for (let i = 0; i < 5; i++) {
    const { data, error } = await supabase.rpc("trim_story_candidates", { keep_days: 21 });
    if (error) {
      await sendAlert("trim-data", `Cleanup failed: ${error.message}`);
      return NextResponse.json({ error: error.message, removed }, { status: 500 });
    }
    const n = typeof data === "number" ? data : 0;
    removed += n;
    if (n < 20000) break;
  }
  return NextResponse.json({ removed });
}
