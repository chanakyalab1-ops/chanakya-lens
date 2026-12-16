import { polarClient, polarProductFor } from "@/lib/polar";
import { getSessionUser } from "@/lib/supabase-user";
import { getMembership, isActiveMember } from "@/lib/membership";
import { readRefCookie } from "@/lib/referral";

// /checkout?plan=monthly|yearly starts a Polar checkout for the signed-in reader.
// (?products=<id> also works, limited to the products configured for sale.)
// The reader's id travels with the payment, so the webhook knows whose membership to start.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;

  const user = await getSessionUser();
  if (!user?.email) return Response.redirect(`${origin}/account/login`, 302);
  if (isActiveMember(await getMembership(user.id))) return Response.redirect(`${origin}/account`, 302);

  const plan = url.searchParams.get("plan");
  const allowed = [polarProductFor("monthly"), polarProductFor("yearly")].filter(Boolean);
  const wanted = plan === "yearly" || plan === "monthly" ? [polarProductFor(plan)] : url.searchParams.getAll("products");
  const products = wanted.filter((p) => p && (allowed.length === 0 || allowed.includes(p)));
  if (products.length === 0) return new Response("Missing or unknown plan.", { status: 400 });

  const ref = readRefCookie(req.headers.get("cookie") ?? "");
  try {
    const checkout = await polarClient().checkouts.create({
      products,
      external_customer_id: user.id,
      customer_email: user.email,
      success_url: `${origin}/account?membership=success`,
      // The creator link the reader arrived through, so the payment can be credited.
      ...(ref ? { metadata: { ref } } : {}),
    });
    return Response.redirect(checkout.url, 302);
  } catch (e) {
    console.error("polar checkout failed:", e);
    return new Response("Could not start checkout.", { status: 500 });
  }
}
