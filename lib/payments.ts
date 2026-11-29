import { paddleConfigured } from "./paddle";
import { razorpayConfigured } from "./razorpay";

export type Provider = "paddle" | "razorpay";

// PAYMENT_PROVIDER=razorpay switches new checkouts to Razorpay. Anything else is Paddle.
// Existing members keep being billed by whoever started their subscription.
export function paymentProvider(): Provider {
  return (process.env.PAYMENT_PROVIDER ?? "").trim().toLowerCase() === "razorpay" ? "razorpay" : "paddle";
}

export function paymentsConfigured(): boolean {
  return paymentProvider() === "razorpay" ? razorpayConfigured() : paddleConfigured();
}

// Which service holds a member's billing. Gift records belong to neither.
export function memberProvider(providerCustomerId: string): Provider | "gift" {
  if (providerCustomerId.startsWith("gift:")) return "gift";
  return providerCustomerId.startsWith("rzp:") ? "razorpay" : "paddle";
}
