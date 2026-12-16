// Creator partnership: 20% of the subscription amount (after discounts, before tax) on every
// payment in the member's first 12 months. Refunds take it back. Paid by wire, $25 minimum.
export const COMMISSION_RATE = 0.2;
export const MIN_PAYOUT_CENTS = 2500;
export const WINDOW_MONTHS = 12;

export function commissionCents(netCents: number, refundedCents = 0): number {
  return Math.max(0, Math.round((netCents - refundedCents) * COMMISSION_RATE));
}

export function addMonths(d: Date, months: number): Date {
  const x = new Date(d.getTime());
  x.setUTCMonth(x.getUTCMonth() + months);
  return x;
}

// The first payment of a subscription always counts. Later ones count until 12 months after it.
export function withinWindow(firstOrderAt: Date | null, occurredAt: Date): boolean {
  if (!firstOrderAt) return true;
  return occurredAt.getTime() < addMonths(firstOrderAt, WINDOW_MONTHS).getTime();
}

export type OrderLike = {
  id: string;
  net_amount: number;
  refunded_amount?: number;
  subscription_id?: string | null;
  metadata?: Record<string, unknown> | null;
  customer?: { external_id?: string | null; email?: string | null } | null;
  subscription?: { metadata?: Record<string, unknown> | null } | null;
};

// The creator link travels with checkout as metadata.ref (copied to the order and subscription).
export function refFromOrder(o: OrderLike): string | null {
  const v = o.metadata?.ref ?? o.subscription?.metadata?.ref;
  return typeof v === "string" && /^[a-z0-9][a-z0-9_-]{1,39}$/.test(v) ? v : null;
}

export type Balance = { earnedCents: number; paidCents: number; owedCents: number; payable: boolean };

export function balanceOf(commissionCentsList: number[], payoutCentsList: number[]): Balance {
  const earnedCents = commissionCentsList.reduce((a, b) => a + b, 0);
  const paidCents = payoutCentsList.reduce((a, b) => a + b, 0);
  const owedCents = Math.max(0, earnedCents - paidCents);
  return { earnedCents, paidCents, owedCents, payable: owedCents >= MIN_PAYOUT_CENTS };
}

export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
