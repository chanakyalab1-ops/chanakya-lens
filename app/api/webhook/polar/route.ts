import { webhooks } from "@polar-sh/sdk/2026-10";
import { savePolarSubscription } from "@/lib/polarServer";
import { sendAlert } from "@/lib/alerts";
import { recordPaymentEvent } from "@/lib/paymentEvents";
import type { PolarSubscription } from "@/lib/polar";
import { applyReferralRefund, recordReferralOrder } from "@/lib/creatorServer";
import type { OrderLike } from "@/lib/creatorProgram";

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
    if (e instanceof webhooks.PolarWebhookVerificationError) {
      await recordPaymentEvent("(signature)", "rejected", "Signature did not match: check POLAR_WEBHOOK_SECRET");
      return Response.json({ received: false }, { status: 403 });
    }
    // Signed but a type this SDK version does not know: acknowledge so Polar does not retry.
    if (e instanceof webhooks.PolarWebhookUnknownTypeError) console.log("polar webhook: unknown type ignored", e.message);
    if (e instanceof webhooks.PolarWebhookUnknownTypeError) {
      await recordPaymentEvent("(unknown type)", "ignored", e.message);
      return Response.json({ received: true }, { status: 202 });
    }
    console.log("polar webhook: rejected", e instanceof Error ? e.message : String(e));
    await recordPaymentEvent("(unreadable)", "rejected", e instanceof Error ? e.message : String(e));
    if (e instanceof webhooks.PolarWebhookError) return Response.json({ received: false }, { status: 400 });
    throw e;
  }

  console.log("polar webhook", event.type);
  try {
    // Every subscription event carries the whole subscription, so one handler keeps the record current:
    // started, renewed, cancelled (still live until the period ends), revoked, past due.
    if (event.type.startsWith("subscription.")) {
      const sub = event.data as unknown as PolarSubscription;
      const outcome = await savePolarSubscription(sub, sub.modified_at ?? new Date().toISOString());
      await recordPaymentEvent(event.type, outcome, `${sub.status}`);
    }
    // Paid orders that came through a creator link earn that creator a commission; refunds take it back.
    else if (event.type === "order.paid") {
      const order = event.data as unknown as OrderLike & { created_at?: string };
      await recordReferralOrder(order, order.created_at ?? new Date().toISOString());
      await recordPaymentEvent(event.type, "saved");
    } else if (event.type === "order.refunded") {
      await applyReferralRefund(event.data as unknown as OrderLike);
      await recordPaymentEvent(event.type, "saved");
    } else {
      await recordPaymentEvent(event.type, "ignored");
    }
  } catch (e) {
    await recordPaymentEvent(event.type, "failed", e instanceof Error ? e.message : String(e));
    await sendAlert("polar-webhook", `${event.type}: ${e instanceof Error ? e.message : String(e)}`);
    // A non-2xx makes Polar retry, so a brief database error does not lose a payment.
    return Response.json({ error: "Handler failed." }, { status: 500 });
  }

  return Response.json({ received: true }, { status: 202 });
}
