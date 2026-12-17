import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MembershipRow } from './paddle';

// In-memory stand-in for the memberships table, so whole payment journeys can be
// replayed: subscribe, renew, fail, cancel, refund, resubscribe, events arriving
// late or twice.
const table = new Map<string, MembershipRow>();
const welcome = vi.fn();

vi.mock('./supabase-server', () => ({
  supabaseServer: () => ({
    from: () => ({
      select: () => ({
        eq: (_c: string, id: string) => ({ maybeSingle: async () => ({ data: table.get(id) ?? null }) }),
      }),
      upsert: async (row: MembershipRow) => {
        table.set(row.user_id, row);
        return { error: null };
      },
    }),
  }),
}));
vi.mock('./welcomeSend', () => ({ sendWelcomeEmail: (...a: unknown[]) => welcome(...a) }));

import { applyMembershipRow } from './membershipSave';

let clock = 0;
const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString();
function ev(over: Partial<MembershipRow> & { t: number }): MembershipRow {
  const { t, ...rest } = over;
  return { user_id: 'u1', provider_customer_id: 'polar:c1', provider_subscription_id: 'sub_A', status: 'active', cancel_at_period_end: false, current_period_end: '2026-02-01T00:00:00Z', plan: 'monthly', last_event_at: at(t), updated_at: at(t), ...rest };
}
const stored = () => table.get('u1');

beforeEach(() => {
  table.clear();
  welcome.mockReset();
  clock = 0;
});

describe('payment journeys', () => {
  it('first payment makes a member and sends one welcome email', async () => {
    await applyMembershipRow(ev({ t: ++clock }));
    expect(stored()?.status).toBe('active');
    expect(welcome).toHaveBeenCalledTimes(1);
  });

  it('the same event delivered twice changes nothing and emails once', async () => {
    await applyMembershipRow(ev({ t: 5 }));
    await applyMembershipRow(ev({ t: 5 }));
    expect(stored()?.status).toBe('active');
    expect(welcome).toHaveBeenCalledTimes(1);
  });

  it('renewals keep the member active without another welcome', async () => {
    await applyMembershipRow(ev({ t: 1 }));
    await applyMembershipRow(ev({ t: 2, current_period_end: '2026-03-01T00:00:00Z' }));
    expect(stored()?.current_period_end).toBe('2026-03-01T00:00:00Z');
    expect(welcome).toHaveBeenCalledTimes(1);
  });

  it('cancelling keeps access to the end of the period, then ends', async () => {
    await applyMembershipRow(ev({ t: 1 }));
    await applyMembershipRow(ev({ t: 2, cancel_at_period_end: true }));
    expect(stored()).toMatchObject({ status: 'active', cancel_at_period_end: true });
    await applyMembershipRow(ev({ t: 3, status: 'canceled', cancel_at_period_end: false }));
    expect(stored()?.status).toBe('canceled');
  });

  it('a late "active" cannot undo a newer cancellation', async () => {
    await applyMembershipRow(ev({ t: 10, status: 'canceled' }));
    await applyMembershipRow(ev({ t: 4, status: 'active' }));
    expect(stored()?.status).toBe('canceled');
  });

  it('a refund (subscription revoked) removes access', async () => {
    await applyMembershipRow(ev({ t: 1 }));
    await applyMembershipRow(ev({ t: 2, status: 'canceled' }));
    expect(stored()?.status).toBe('canceled');
  });

  it('resubscribing after cancelling restores access', async () => {
    await applyMembershipRow(ev({ t: 1 }));
    await applyMembershipRow(ev({ t: 2, status: 'canceled' }));
    await applyMembershipRow(ev({ t: 3, provider_subscription_id: 'sub_B', status: 'active' }));
    expect(stored()).toMatchObject({ provider_subscription_id: 'sub_B', status: 'active' });
  });

  it('an old subscription ending cannot cancel a newer live one', async () => {
    await applyMembershipRow(ev({ t: 1 }));
    await applyMembershipRow(ev({ t: 2, status: 'canceled' }));
    await applyMembershipRow(ev({ t: 3, provider_subscription_id: 'sub_B', status: 'active' }));
    await applyMembershipRow(ev({ t: 4, provider_subscription_id: 'sub_A', status: 'canceled' }));
    expect(stored()).toMatchObject({ provider_subscription_id: 'sub_B', status: 'active' });
  });

  it('an abandoned checkout (pending) never grants access or sends email', async () => {
    await applyMembershipRow(ev({ t: 1, status: 'pending' }));
    expect(welcome).not.toHaveBeenCalled();
    expect(['pending', undefined]).toContain(stored()?.status);
  });

  it('a failed payment then a successful retry does not send a second welcome', async () => {
    await applyMembershipRow(ev({ t: 1 }));
    await applyMembershipRow(ev({ t: 2, status: 'past_due' }));
    await applyMembershipRow(ev({ t: 3, status: 'active' }));
    expect(stored()?.status).toBe('active');
    expect(welcome).toHaveBeenCalledTimes(1);
  });
});
