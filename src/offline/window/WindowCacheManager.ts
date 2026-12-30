import { QueryClient } from '@tanstack/react-query';
import * as apiService from 'src/api/services';
import { getUserOfflineStorage } from '../storage/mmkvStorage';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { BaseEntitySnapshot, SyncEntityType } from '../types';

const QUERY_CACHE_PREFIX = 'qcache:';
const BASE_SNAPSHOT_PREFIX = 'base:';
const MONTHS_WITH_DATA_KEY = 'meta:months_with_data';

export interface MonthSlot {
  year: number;
  month: number;
  key: string; // e.g. "2026-12"
}

export interface ThreeMonthWindow {
  prev: MonthSlot;
  current: MonthSlot;
  next: MonthSlot;
}

export function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getThreeMonthWindow(refDate: Date = new Date()): ThreeMonthWindow {
  const curYear = refDate.getFullYear();
  const curMonth = refDate.getMonth() + 1;

  const prevDate = new Date(curYear, curMonth - 2, 1);
  const nextDate = new Date(curYear, curMonth, 1);

  return {
    prev: {
      year: prevDate.getFullYear(),
      month: prevDate.getMonth() + 1,
      key: formatMonthKey(prevDate.getFullYear(), prevDate.getMonth() + 1),
    },
    current: {
      year: curYear,
      month: curMonth,
      key: formatMonthKey(curYear, curMonth),
    },
    next: {
      year: nextDate.getFullYear(),
      month: nextDate.getMonth() + 1,
      key: formatMonthKey(nextDate.getFullYear(), nextDate.getMonth() + 1),
    },
  };
}

const GLOBAL_ROOT_KEYS = new Set([
  'user',
  'credit-cards',
  'incomes',
  'incomes-total',
  'fixed-expenses',
  'goals',
  'debts',
]);

export function extractMonthFromQueryKey(
  queryKey: readonly unknown[]
): { year: number; month: number; key: string } | null {
  if (!Array.isArray(queryKey) || queryKey.length < 3) return null;
  const root = String(queryKey[0]);

  if (root === 'debts-summary') {
    const a = Number(queryKey[1]);
    const b = Number(queryKey[2]);
    // debts-summary uses [month, year]
    if (a >= 1 && a <= 12 && b >= 1970) {
      return { year: b, month: a, key: formatMonthKey(b, a) };
    }
    if (b >= 1 && b <= 12 && a >= 1970) {
      return { year: a, month: b, key: formatMonthKey(a, b) };
    }
    return null;
  }

  // Standard [root, ..., year, month]
  const indices: [number, number][] = [];
  if (root === 'envelopes' && queryKey[1] === 'with-amount') {
    indices.push([2, 3]);
  } else if (root === 'transactions' && queryKey[1] === 'by-card') {
    indices.push([3, 4]);
  } else if (root === 'transactions' && queryKey[1] === 'cards-summary') {
    indices.push([2, 3]);
  } else if (root === 'transactions') {
    indices.push([2, 3]);
  } else if (
    root === 'upcoming-pending' ||
    root === 'processed-incomes' ||
    root === 'processed-incomes-total' ||
    root === 'goals-cumulative' ||
    root === 'graph-analytics-current-envelopes' ||
    root === 'graph-analytics-envelopes-month-overview'
  ) {
    indices.push([1, 2]);
  }

  for (const [yi, mi] of indices) {
    const y = Number(queryKey[yi]);
    const m = Number(queryKey[mi]);
    if (
      Number.isInteger(y) &&
      y >= 1970 &&
      Number.isInteger(m) &&
      m >= 1 &&
      m <= 12
    ) {
      return { year: y, month: m, key: formatMonthKey(y, m) };
    }
  }

  return null;
}

export function isQueryEligibleForMMKV(
  queryKey: readonly unknown[],
  monthsWithData: Set<string>,
  outboxMonths: Set<string>,
  refDate: Date = new Date()
): boolean {
  if (!Array.isArray(queryKey) || queryKey.length === 0) return false;
  const root = String(queryKey[0]);

  if (GLOBAL_ROOT_KEYS.has(root)) return true;
  if (root === 'envelopes' && queryKey.length === 1) return true;
  if (root === 'processed-incomes' && queryKey[1] === 'months') return true;

  const extracted = extractMonthFromQueryKey(queryKey);
  if (!extracted) return false;

  if (outboxMonths.has(extracted.key)) return true;

  const win = getThreeMonthWindow(refDate);
  if (extracted.key === win.current.key) return true;

  if (extracted.key === win.prev.key || extracted.key === win.next.key) {
    return monthsWithData.has(extracted.key);
  }

  return false;
}

function getMonthsWithData(userId: string): Set<string> {
  const arr =
    getUserOfflineStorage(userId).getJSON<string[]>(MONTHS_WITH_DATA_KEY) ?? [];
  return new Set(arr);
}

function saveMonthsWithData(userId: string, set: Set<string>): void {
  getUserOfflineStorage(userId).setJSON(
    MONTHS_WITH_DATA_KEY,
    Array.from(set)
  );
}

function markMonthHasData(userId: string, year: number, month: number): void {
  const key = formatMonthKey(year, month);
  const current = getMonthsWithData(userId);
  if (!current.has(key)) {
    current.add(key);
    saveMonthsWithData(userId, current);
  }
}

export function saveBaseSnapshotIfClean(
  userId: string,
  entityType: SyncEntityType,
  entity: Record<string, any>
): void {
  if (!entity?.id) return;
  if (useOfflineSyncStore.getState().hasPendingOperationForEntity(entity.id)) {
    return;
  }
  const entry: BaseEntitySnapshot = {
    entityType,
    entityId: String(entity.id),
    version: Number(entity.version ?? 1),
    snapshot: entity,
  };
  getUserOfflineStorage(userId).setJSON(
    `${BASE_SNAPSHOT_PREFIX}${entity.id}`,
    entry
  );
}

export function saveBaseSnapshotForce(
  userId: string,
  entityType: SyncEntityType,
  entity: Record<string, any>
): void {
  if (!entity?.id) return;
  const entry: BaseEntitySnapshot = {
    entityType,
    entityId: String(entity.id),
    version: Number(entity.version ?? 1),
    snapshot: entity,
  };
  getUserOfflineStorage(userId).setJSON(
    `${BASE_SNAPSHOT_PREFIX}${entity.id}`,
    entry
  );
}

export function getBaseSnapshot(
  userId: string,
  entityId: string
): BaseEntitySnapshot | null {
  return getUserOfflineStorage(userId).getJSON<BaseEntitySnapshot>(
    `${BASE_SNAPSHOT_PREFIX}${entityId}`
  );
}

export function removeBaseSnapshot(userId: string, entityId: string): void {
  getUserOfflineStorage(userId).removeKey(`${BASE_SNAPSHOT_PREFIX}${entityId}`);
}

function extractEntitiesForBaseStore(
  userId: string,
  queryKey: readonly unknown[],
  data: any
): void {
  if (!data) return;
  const root = String(queryKey[0]);

  if (root === 'envelopes' && Array.isArray(data)) {
    for (const item of data) {
      saveBaseSnapshotIfClean(userId, 'envelopes', item);
    }
    return;
  }

  const items: any[] | null = Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data)
      ? data
      : null;

  if (!items) return;

  if (root === 'transactions' || root === 'upcoming-pending') {
    for (const tx of items) {
      saveBaseSnapshotIfClean(userId, 'transactions', tx);
      if (Array.isArray(tx?.entries)) {
        for (const entry of tx.entries) {
          saveBaseSnapshotIfClean(userId, 'transaction-entries', entry);
        }
      }
    }
  } else if (root === 'credit-cards') {
    for (const item of items) {
      saveBaseSnapshotIfClean(userId, 'credit-cards', item);
    }
  } else if (root === 'fixed-expenses') {
    for (const item of items) {
      saveBaseSnapshotIfClean(userId, 'fixed-expenses', item);
    }
  } else if (root === 'debts') {
    for (const item of items) {
      saveBaseSnapshotIfClean(userId, 'debts', item);
    }
  } else if (root === 'goals') {
    for (const item of items) {
      saveBaseSnapshotIfClean(userId, 'goals', item);
    }
  } else if (root === 'incomes') {
    for (const item of items) {
      saveBaseSnapshotIfClean(userId, 'incomes', item);
    }
  } else if (root === 'processed-incomes' && queryKey[1] !== 'months') {
    for (const item of items) {
      saveBaseSnapshotIfClean(userId, 'processed-incomes', item);
    }
  }
}

function detectDataInQuery(
  userId: string,
  queryKey: readonly unknown[],
  data: any
): void {
  if (!data) return;
  const root = String(queryKey[0]);

  if (root === 'processed-incomes' && queryKey[1] === 'months' && typeof data === 'object') {
    const monthsSet = getMonthsWithData(userId);
    let changed = false;
    for (const [yearStr, months] of Object.entries(data)) {
      const y = Number(yearStr);
      if (!Array.isArray(months) || !Number.isInteger(y)) continue;
      for (const m of months) {
        const key = formatMonthKey(y, Number(m));
        if (!monthsSet.has(key)) {
          monthsSet.add(key);
          changed = true;
        }
      }
    }
    if (changed) saveMonthsWithData(userId, monthsSet);
    return;
  }

  const extracted = extractMonthFromQueryKey(queryKey);
  if (!extracted) return;

  if (root === 'transactions' && Array.isArray(data?.data) && data.data.length > 0) {
    markMonthHasData(userId, extracted.year, extracted.month);
  } else if (root === 'processed-incomes' && Array.isArray(data?.data) && data.data.length > 0) {
    markMonthHasData(userId, extracted.year, extracted.month);
  } else if (
    root === 'processed-incomes-total' &&
    Number(data?.total ?? 0) > 0
  ) {
    markMonthHasData(userId, extracted.year, extracted.month);
  } else if (
    root === 'envelopes' &&
    queryKey[1] === 'with-amount' &&
    Array.isArray(data) &&
    data.some(
      (e: any) =>
        Math.abs(Number(e?.amount ?? 0)) > 0 || Number(e?.used ?? 0) > 0
    )
  ) {
    markMonthHasData(userId, extracted.year, extracted.month);
  }
}

export function persistSingleQueryToMMKV(
  userId: string,
  queryKey: readonly unknown[],
  data: any,
  refDate: Date = new Date()
): void {
  if (data === undefined) return;
  const monthsWithData = getMonthsWithData(userId);
  const outboxMonths = useOfflineSyncStore.getState().getPendingMonthKeys();
  if (!isQueryEligibleForMMKV(queryKey, monthsWithData, outboxMonths, refDate)) {
    return;
  }

  const storageKey = `${QUERY_CACHE_PREFIX}${JSON.stringify(queryKey)}`;
  getUserOfflineStorage(userId).setJSON(storageKey, {
    queryKey,
    data,
    savedAt: Date.now(),
  });
}

export function pruneOutOfWindowCache(
  userId: string,
  refDate: Date = new Date()
): number {
  const storage = getUserOfflineStorage(userId);
  const monthsWithData = getMonthsWithData(userId);
  const outboxMonths = useOfflineSyncStore.getState().getPendingMonthKeys();
  let removedCount = 0;

  for (const key of storage.getAllKeys()) {
    if (!key.startsWith(QUERY_CACHE_PREFIX)) continue;
    const rawKey = key.slice(QUERY_CACHE_PREFIX.length);
    let parsedKey: unknown[];
    try {
      parsedKey = JSON.parse(rawKey);
    } catch {
      storage.removeKey(key);
      removedCount += 1;
      continue;
    }

    if (
      !isQueryEligibleForMMKV(parsedKey, monthsWithData, outboxMonths, refDate)
    ) {
      storage.removeKey(key);
      removedCount += 1;
    }
  }

  return removedCount;
}

const hydratedUsers = new Set<string>();
const subscribedUsers = new Set<string>();
let activeUnsubscribe: (() => void) | null = null;

export function hydrateQueryClientFromMMKV(
  userId: string,
  queryClient: QueryClient
): number {
  if (!userId) return 0;
  const storage = getUserOfflineStorage(userId);
  let count = 0;

  for (const key of storage.getAllKeys()) {
    if (!key.startsWith(QUERY_CACHE_PREFIX)) continue;
    const entry = storage.getJSON<{ queryKey: unknown[]; data: any; savedAt: number }>(
      key
    );
    if (!entry || !Array.isArray(entry.queryKey) || entry.data === undefined) {
      continue;
    }
    const existing = queryClient.getQueryData(entry.queryKey);
    if (existing === undefined) {
      queryClient.setQueryData(entry.queryKey, entry.data, {
        updatedAt: entry.savedAt || Date.now(),
      });
      count += 1;
    }
  }

  hydratedUsers.add(userId);
  return count;
}

export function subscribeQueryClientToMMKV(
  userId: string,
  queryClient: QueryClient
): void {
  if (!userId || subscribedUsers.has(userId)) return;
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  subscribedUsers.clear();
  subscribedUsers.add(userId);

  activeUnsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated') return;
    if (event.action.type !== 'success') return;
    const query = event.query;
    const data = query.state.data;
    if (data === undefined) return;

    const queryKey = query.queryKey;
    detectDataInQuery(userId, queryKey, data);
    if (useOfflineSyncStore.getState().isOnline) {
      extractEntitiesForBaseStore(userId, queryKey, data);
    }
    persistSingleQueryToMMKV(userId, queryKey, data);
  });
}

export function resetWindowCacheSession(): void {
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  hydratedUsers.clear();
  subscribedUsers.clear();
}

async function prefetchMonthData(
  queryClient: QueryClient,
  year: number,
  month: number,
  envelopeIds: string[]
): Promise<void> {
  await Promise.allSettled([
    queryClient.prefetchQuery({
      queryKey: ['envelopes', 'with-amount', year, month],
      queryFn: () =>
        apiService.listWithAmount(year, month).then((res) => res.data),
    }),
    queryClient.prefetchQuery({
      queryKey: ['transactions', 'cards-summary', year, month],
      queryFn: () =>
        apiService.getCardsMonthlySummary(year, month).then((res) => res.data),
    }),
    queryClient.prefetchQuery({
      queryKey: ['processed-incomes', year, month],
      queryFn: () =>
        apiService
          .processedIncomes(year, month, { page: 0, pageSize: 100 })
          .then((res) => res.data),
    }),
    queryClient.prefetchQuery({
      queryKey: ['processed-incomes-total', year, month],
      queryFn: () =>
        apiService.getTotalProcessedIncomes(year, month).then((res) => res.data),
    }),
    queryClient.prefetchQuery({
      queryKey: ['debts-summary', month, year],
      queryFn: () =>
        apiService.getDebtSummary(month, year).then((res) => res.data),
    }),
    queryClient.prefetchQuery({
      queryKey: ['upcoming-pending', year, month],
      queryFn: () =>
        apiService
          .getUpcomingPendingPayments({
            page: 0,
            pageSize: 100,
            orderBy: 'date',
            order: 'asc',
            year,
            month,
          })
          .then((res) => res.data),
    }),
    queryClient.prefetchQuery({
      queryKey: ['goals-cumulative', year, month],
      queryFn: () =>
        apiService.getGoalsCumulativeAmount(year, month).then((res) => res.data),
    }),
    ...envelopeIds.map((envId) =>
      queryClient.prefetchQuery({
        queryKey: [
          'transactions',
          envId,
          year,
          month,
          undefined,
        ],
        queryFn: () =>
          apiService
            .listTransactionsByEnvelope(envId, year, month, {
              page: 0,
              pageSize: 100,
              orderBy: 'date',
              order: 'desc',
            })
            .then((res) => res.data),
      })
    ),
  ]);
}

let isPrefetching = false;

export async function prefetchThreeMonthWindow(
  userId: string,
  queryClient: QueryClient,
  refDate: Date = new Date()
): Promise<void> {
  if (!userId || !useOfflineSyncStore.getState().isOnline || isPrefetching) {
    return;
  }
  isPrefetching = true;
  try {
    const win = getThreeMonthWindow(refDate);

    // 1. Prefetch global datasets
    const [envelopesRes, processedMonthsRes] = await Promise.allSettled([
      queryClient.fetchQuery({
        queryKey: ['envelopes'],
        queryFn: () => apiService.listEnvelopes().then((res) => res.data),
        staleTime: 10000,
      }),
      queryClient.fetchQuery({
        queryKey: ['processed-incomes', 'months'],
        queryFn: () =>
          apiService.processedIncomesMonth().then((res) => res.data),
        staleTime: 10000,
      }),
      queryClient.prefetchQuery({
        queryKey: ['credit-cards'],
        queryFn: () =>
          apiService
            .listCreditCards({ page: 0, pageSize: 100 })
            .then((res) => res.data),
      }),
      queryClient.prefetchQuery({
        queryKey: ['incomes'],
        queryFn: () =>
          apiService
            .listIncomes({ page: 0, pageSize: 100 })
            .then((res) => res.data),
      }),
      queryClient.prefetchQuery({
        queryKey: ['incomes-total'],
        queryFn: () => apiService.listTotalIncomes().then((res) => res.data),
      }),
      queryClient.prefetchQuery({
        queryKey: ['fixed-expenses'],
        queryFn: () =>
          apiService
            .listFixedExpenses({ page: 0, pageSize: 100 })
            .then((res) => res.data),
      }),
      queryClient.prefetchQuery({
        queryKey: ['goals'],
        queryFn: () =>
          apiService
            .listGoals({ page: 0, pageSize: 100 })
            .then((res) => res.data),
      }),
      queryClient.prefetchQuery({
        queryKey: ['debts'],
        queryFn: () =>
          apiService
            .listDebts({ page: 0, pageSize: 100 })
            .then((res) => res.data),
      }),
    ]);

    const envelopeIds: string[] =
      envelopesRes.status === 'fulfilled' && Array.isArray(envelopesRes.value)
        ? envelopesRes.value.map((e: any) => e.id).filter(Boolean)
        : [];

    // 2. Always prefetch current calendar month (M)
    await prefetchMonthData(
      queryClient,
      win.current.year,
      win.current.month,
      envelopeIds
    );

    // 3. Determine which adjacent months (M-1 and M+1) actually have data
    const processedMonths =
      processedMonthsRes.status === 'fulfilled'
        ? processedMonthsRes.value
        : {};
    const monthsWithData = getMonthsWithData(userId);

    for (const slot of [win.prev, win.next]) {
      const yearMonths = (processedMonths as Record<string, number[]>)?.[
        String(slot.year)
      ];
      let hasData =
        (Array.isArray(yearMonths) && yearMonths.includes(slot.month)) ||
        monthsWithData.has(slot.key);

      if (!hasData) {
        // Lightweight probe: check if envelopes have non-zero balance/used or upcoming transactions exist
        try {
          const [envList, pendingList] = await Promise.all([
            apiService.listWithAmount(slot.year, slot.month).then((r) => r.data),
            apiService
              .getUpcomingPendingPayments({
                page: 0,
                pageSize: 10,
                year: slot.year,
                month: slot.month,
              })
              .then((r) => r.data),
          ]);
          const envHasData =
            Array.isArray(envList) &&
            envList.some(
              (e: any) =>
                Math.abs(Number(e?.amount ?? 0)) > 0 ||
                Number(e?.used ?? 0) > 0
            );
          const pendingHasData = (pendingList?.data?.length ?? 0) > 0;
          hasData = envHasData || pendingHasData;
        } catch {
          hasData = false;
        }
      }

      if (hasData) {
        markMonthHasData(userId, slot.year, slot.month);
        await prefetchMonthData(queryClient, slot.year, slot.month, envelopeIds);
      }
    }

    // 4. Prune out-of-window months (keeping any month with pending outbox operations)
    pruneOutOfWindowCache(userId, refDate);
  } finally {
    isPrefetching = false;
  }
}
