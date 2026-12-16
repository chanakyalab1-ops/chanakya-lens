import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/supabase-user";
import { polarClient } from "@/lib/polar";

// Opens Polar's hosted customer portal, where a member can cancel or update their card.
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  try {
    const session = await polarClient().customerSessions.create({
      external_customer_id: user.id,
      return_url: `${new URL(req.url).origin}/account`,
    });
    return NextResponse.json({ url: session.customer_portal_url });
  } catch (e) {
    console.error("polar portal failed:", e);
    return NextResponse.json({ error: "Could not open billing." }, { status: 500 });
  }
}
