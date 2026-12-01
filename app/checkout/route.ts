import { polarClient } from "@/lib/polar";

// /checkout?products=<product id> starts a Polar checkout and sends the reader there.
// Polar shows its own confirmation page after payment, so no success URL is set.
export async function GET(req: Request) {
  const products = new URL(req.url).searchParams.getAll("products").filter(Boolean);
  if (products.length === 0) return new Response("Missing products query parameter.", { status: 400 });

  try {
    const checkout = await polarClient().checkouts.create({ products });
    return Response.redirect(checkout.url, 302);
  } catch (e) {
    console.error("polar checkout failed:", e);
    return new Response("Could not start checkout.", { status: 500 });
  }
}
