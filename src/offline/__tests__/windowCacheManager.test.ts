import { QueryClient } from '@tanstack/react-query';
import * as apiService from 'src/api/services';
import * as groupsService from 'src/features/groups/api/groupsService';
import * as notificationsService from 'src/features/notifications/api/notificationsService';
import { getUserOfflineStorage } from '../storage/mmkvStorage';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import {
  getThreeMonthWindow,
  isQueryEligibleForMMKV,
  prefetchThreeMonthWindow,
} from '../window/WindowCacheManager';

describe('WindowCacheManager (3-Month Sliding Window)', () => {
  const refDec2026 = new Date(2026, 11, 15); // Dec 2026

  beforeEach(() => {
    jest.restoreAllMocks();
    useOfflineSyncStore.setState({
      activeUserId: 'user-prefetch',
      isOnline: true,
      outbox: [],
      openConflicts: [],
      entityStatusMap: {},
    });
    getUserOfflineStorage('user-prefetch').clearAll();
  });

  it('computes prev, current, and next across year boundary', () => {
    const win = getThreeMonthWindow(refDec2026);
    expect(win.prev).toEqual({ year: 2026, month: 11, key: '2026-11' });
    expect(win.current).toEqual({ year: 2026, month: 12, key: '2026-12' });
    expect(win.next).toEqual({ year: 2027, month: 1, key: '2027-01' });
  });

  it('always persists global keys, yearly analytics in window, and current month queries', () => {
    const emptyMonths = new Set<string>();
    const emptyOutbox = new Set<string>();

    expect(isQueryEligibleForMMKV(['envelopes'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(isQueryEligibleForMMKV(['credit-cards'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(isQueryEligibleForMMKV(['groups'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(isQueryEligibleForMMKV(['group-invitations'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(isQueryEligibleForMMKV(['notifications', 0, 30], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(isQueryEligibleForMMKV(['notifications-unread-count'], emptyMonths, emptyOutbox, refDec2026)).toBe(true);
    expect(
      isQueryEligibleForMMKV(['graph-analytics-envelopes-by-year', 2026], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['graph-analytics-envelopes-by-year', 2027], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['graph-analytics-envelopes-by-year', 2024], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(false);
    expect(
      isQueryEligibleForMMKV(['envelopes', 'with-amount', 2026, 12], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['transactions', 'env-1', 2026, 12], emptyMonths, emptyOutbox, refDec2026)
    ).toBe(true);
    expect(
      isQueryEligibleForMMKV(['transactions', 'by-card', 'card-1', 2026, 12], emptyMonths, emptyOutbox, refDec2026)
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
      isQueryEligibleForMMKV(['transactions', 'by-card', 'card-1', 2026, 11], onlyNovHasData, emptyOutbox, refDec2026)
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

  it('eagerly fetches all 3 months (envelopes, cards, charts, groups, notifications) and flushes to MMKV', async () => {
    jest.spyOn(apiService, 'listEnvelopes').mockResolvedValue({
      data: [{ id: 'env-1', name: 'Food', color: '#1877F2', percentage: 50 }],
    } as any);
    jest.spyOn(apiService, 'processedIncomesMonth').mockResolvedValue({
      data: { 2026: [11, 12], 2027: [1] },
    } as any);
    jest.spyOn(apiService, 'listCreditCards').mockResolvedValue({
      data: { data: [{ id: 'card-1', name: 'Visa', flag: 'Visa', type: 'Credit' }] },
    } as any);
    jest.spyOn(apiService, 'listIncomes').mockResolvedValue({ data: { data: [] } } as any);
    jest.spyOn(apiService, 'listTotalIncomes').mockResolvedValue({ data: { total: 5000 } } as any);
    jest.spyOn(apiService, 'listFixedExpenses').mockResolvedValue({ data: { data: [] } } as any);
    jest.spyOn(apiService, 'listGoals').mockResolvedValue({ data: { data: [] } } as any);
    jest.spyOn(apiService, 'listDebts').mockResolvedValue({ data: { data: [] } } as any);
    jest.spyOn(apiService, 'listAnalyticsEnvelopesByYear').mockResolvedValue({
      data: { categories: [], series: [] },
    } as any);
    jest.spyOn(apiService, 'listWithAmount').mockResolvedValue({
      data: [{ id: 'env-1', name: 'Food', amount: 300, used: 20 }],
    } as any);
    jest.spyOn(apiService, 'listAnalyticsCurrentEnvelopes').mockResolvedValue({
      data: { labels: [], colors: [], values: [], subValues: [], pureValues: [] },
    } as any);
    jest.spyOn(apiService, 'listAnalyticsEnvelopesMonthOverview').mockResolvedValue({
      data: [],
    } as any);
    jest.spyOn(apiService, 'getCardsMonthlySummary').mockResolvedValue({
      data: { 'card-1': { total: 100, count: 1 } },
    } as any);
    jest.spyOn(apiService, 'processedIncomes').mockResolvedValue({ data: { data: [] } } as any);
    jest.spyOn(apiService, 'getTotalProcessedIncomes').mockResolvedValue({ data: { total: 0 } } as any);
    jest.spyOn(apiService, 'getDebtSummary').mockResolvedValue({
      data: { totalDebt: 0, totalPaid: 0, totalRemaining: 0 },
    } as any);
    jest.spyOn(apiService, 'getUpcomingPendingPayments').mockResolvedValue({
      data: { data: [] },
    } as any);
    jest.spyOn(apiService, 'getGoalsCumulativeAmount').mockResolvedValue({ data: 0 } as any);
    const envTxSpy = jest.spyOn(apiService, 'listTransactionsByEnvelope').mockResolvedValue({
      data: { data: [{ id: 'tx-1', description: 'Lunch', amount: '50' }], totalItems: 1 },
    } as any);
    const cardTxSpy = jest.spyOn(apiService, 'listTransactionsByCard').mockResolvedValue({
      data: { data: [{ id: 'tx-2', description: 'Coffee', amount: '12' }], totalItems: 1 },
    } as any);
    jest.spyOn(groupsService, 'listGroups').mockResolvedValue([{ id: 'g-1', name: 'Home' }] as any);
    jest.spyOn(groupsService, 'listGroupInvitations').mockResolvedValue([] as any);
    jest.spyOn(groupsService, 'listGroupSplits').mockResolvedValue([] as any);
    jest.spyOn(groupsService, 'listGroupTransfers').mockResolvedValue([] as any);
    jest.spyOn(notificationsService, 'listNotifications').mockResolvedValue({
      items: [],
      unreadCount: 0,
      total: 0,
    } as any);

    const qc = new QueryClient();
    await prefetchThreeMonthWindow('user-prefetch', qc, refDec2026);

    // All 3 months fetched for envelopes AND credit cards
    expect(envTxSpy).toHaveBeenCalledWith('env-1', 2026, 11, expect.any(Object));
    expect(envTxSpy).toHaveBeenCalledWith('env-1', 2026, 12, expect.any(Object));
    expect(envTxSpy).toHaveBeenCalledWith('env-1', 2027, 1, expect.any(Object));
    expect(cardTxSpy).toHaveBeenCalledWith('card-1', 2026, 11, expect.any(Object));
    expect(cardTxSpy).toHaveBeenCalledWith('card-1', 2026, 12, expect.any(Object));
    expect(cardTxSpy).toHaveBeenCalledWith('card-1', 2027, 1, expect.any(Object));

    // Flushed into MMKV storage
    const storedKeys = getUserOfflineStorage('user-prefetch').getAllKeys();
    expect(storedKeys).toContain(`qcache:${JSON.stringify(['transactions', 'env-1', 2026, 11])}`);
    expect(storedKeys).toContain(`qcache:${JSON.stringify(['transactions', 'env-1', 2026, 12])}`);
    expect(storedKeys).toContain(`qcache:${JSON.stringify(['transactions', 'env-1', 2027, 1])}`);
    expect(storedKeys).toContain(`qcache:${JSON.stringify(['transactions', 'by-card', 'card-1', 2026, 11])}`);
    expect(storedKeys).toContain(`qcache:${JSON.stringify(['groups'])}`);
    expect(storedKeys).toContain(`qcache:${JSON.stringify(['notifications', 0, 30])}`);
  });
});
