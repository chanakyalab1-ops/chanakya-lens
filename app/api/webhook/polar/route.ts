import { webhooks } from "@polar-sh/sdk/2026-10";

// Polar webhook. Stays public: the signature is the authentication.
export async function POST(req: Request) {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook not configured." }, { status: 503 });

  const body = await req.text();
  const headers = {
    "webhook-id": req.headers.get("webhook-id") ?? "",
    "webhook-timestamp": req.headers.get("webhook-timestamp") ?? "",
    "webhook-signature": req.headers.get("webhook-signature") ?? "",
  };

  let event: Awaited<ReturnType<typeof webhooks.validateEvent>>;
  try {
    event = await webhooks.validateEvent(body, headers, secret);
  } catch (e) {
    if (e instanceof webhooks.PolarWebhookVerificationError) return Response.json({ received: false }, { status: 403 });
    // Signed but a type this SDK version does not know: acknowledge so Polar does not retry.
    if (e instanceof webhooks.PolarWebhookUnknownTypeError) return Response.json({ received: true }, { status: 202 });
    if (e instanceof webhooks.PolarWebhookError) return Response.json({ received: false }, { status: 400 });
    throw e;
  }

  console.log("polar webhook", event.type);
  switch (event.type) {
    case "order.paid":
      // TODO: a paid order. Deduplicate on the webhook-id header, then grant access.
      break;
    case "customer.state_changed":
      // TODO: reconcile the member's access from the customer state (granted benefits).
      break;
    default:
      break;
  }

  return Response.json({ received: true }, { status: 202 });
}
