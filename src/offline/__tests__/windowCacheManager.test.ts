import {
  getThreeMonthWindow,
  isQueryEligibleForMMKV,
} from '../window/WindowCacheManager';

describe('WindowCacheManager (3-Month Sliding Window)', () => {
  const refDec2026 = new Date(2026, 11, 15); // Dec 2026

  it('computes prev, current, and next across year boundary', () => {
    const win = getThreeMonthWindow(refDec2026);
    expect(win.prev).toEqual({ year: 2026, month: 11, key: '2026-11' });
    expect(win.current).toEqual({ year: 2026, month: 12, key: '2026-12' });
    expect(win.next).toEqual({ year: 2027, month: 1, key: '2027-01' });
  });

  it('always persists global keys and current month queries', () => {
    const emptyMonths = new Set<string>();
    const emptyOutbox = new Set<string>();

    expect(isQueryEligibleForMMKV(['envelopes'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(isQueryEligibleForMMKV(['credit-cards'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(
      isQueryEligibleForMMKV(['envelopes', 'with-amount', 2026, 12], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['transactions', 'env-1', 2026, 12], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['debts-summary', 12, 2026], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
  });

  it('persists prev and next months ONLY when they have data', () => {
    const onlyNovHasData = new Set(['2026-11']);
    const emptyOutbox = new Set<string>();

    expect(
      isQueryEligibleForMMKV(['envelopes', 'with-amount', 2026, 11], onlyNovHasData, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['envelopes', 'with-amount', 2027, 1], onlyNovHasData, emptyOutbox, refDec2026)
    ).toBe(false);
  });

  it('evicts months outside [M-1, M, M+1] unless referenced by pending Outbox', () => {
    const monthsWithData = new Set(['2026-10', '2026-11', '2027-01', '2027-02']);

    expect(
      isQueryEligibleForMMKV(['transactions', 'env-1', 2026, 10], monthsWithData, new Set(), refDec2026)
    ).toBe(false);

    // Keep if outbox still has unsynced operation for that month
    expect(
      isQueryEligibleForMMKV(
        ['transactions', 'env-1', 2026, 10],
        monthsWithData,
        new Set(['2026-10']),
        refDec2026
      )
    ).toBe(true);
  });
});
