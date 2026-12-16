import { paddleConfigured } from "./paddle";
import { razorpayConfigured } from "./razorpay";
import { polarConfigured } from "./polar";

export type Provider = "paddle" | "razorpay" | "polar";

// PAYMENT_PROVIDER=razorpay or polar switches new checkouts to that provider. Anything else is Paddle.
// Existing members keep being billed by whoever started their subscription.
export function paymentProvider(): Provider {
  const v = (process.env.PAYMENT_PROVIDER ?? "").trim().toLowerCase();
  return v === "razorpay" || v === "polar" ? v : "paddle";
}

export function paymentsConfigured(): boolean {
  const p = paymentProvider();
  return p === "razorpay" ? razorpayConfigured() : p === "polar" ? polarConfigured() : paddleConfigured();
}

// Which service holds a member's billing. Gift records belong to neither.
export function memberProvider(providerCustomerId: string): Provider | "gift" {
  if (providerCustomerId.startsWith("gift:")) return "gift";
  if (providerCustomerId.startsWith("rzp:")) return "razorpay";
  return providerCustomerId.startsWith("polar:") ? "polar" : "paddle";
}

// Which billing screen a member's Manage button should open.
export function manageProvider(providerCustomerId: string): Provider {
  const p = memberProvider(providerCustomerId);
  return p === "gift" ? "paddle" : p;
}
