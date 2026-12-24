import { supabaseServer } from "./supabase-server";

export type PaymentOutcome = "saved" | "skipped" | "ignored" | "failed" | "rejected";

export function eventRow(type: string, outcome: PaymentOutcome, note?: string, provider = "polar") {
  return { provider, type: type.slice(0, 80), outcome, note: note ? note.slice(0, 300) : null };
}

// Best effort: if the table is missing or the write fails, the webhook carries on.
export async function recordPaymentEvent(type: string, outcome: PaymentOutcome, note?: string): Promise<void> {
  try {
    await supabaseServer().from("payment_events").insert(eventRow(type, outcome, note));
  } catch {
    /* logging must never break a payment */
  }
}
