import { QueryClient } from '@tanstack/react-query';
import * as apiService from 'src/api/services';
import {
  listGroupInvitations,
  listGroups,
  listGroupSplits,
  listGroupTransfers,
} from 'src/features/groups/api/groupsService';
import { listNotifications } from 'src/features/notifications/api/notificationsService';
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
  'groups',
  'group-invitations',
  'group-splits',
  'group-transfers',
  'notifications',
  'notifications-unread-count',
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

  const win = getThreeMonthWindow(refDate);

  if (root === 'graph-analytics-envelopes-by-year') {
    const y = Number(queryKey[1]);
    return y === win.prev.year || y === win.current.year || y === win.next.year;
  }

  const extracted = extractMonthFromQueryKey(queryKey);
  if (!extracted) return false;

  if (outboxMonths.has(extracted.key)) return true;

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
  } else if (
    root === 'transactions' &&
    queryKey[1] === 'cards-summary' &&
    typeof data === 'object' &&
    Object.values(data).some((v: any) => Number(v?.count ?? 0) > 0 || Number(v?.total ?? 0) > 0)
  ) {
    markMonthHasData(userId, extracted.year, extracted.month);
  } else if (
    root === 'upcoming-pending' &&
    Array.isArray(data?.data) &&
    data.data.length > 0
  ) {
    markMonthHasData(userId, extracted.year, extracted.month);
  } else if (
    root === 'debts-summary' &&
    Number(data?.totalDebt ?? 0) > 0
  ) {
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

export function flushEligibleCacheToMMKV(
  userId: string,
  queryClient: QueryClient,
  refDate: Date = new Date()
): void {
  if (!userId) return;
  const queries = queryClient.getQueryCache().getAll();
  const isOnline = useOfflineSyncStore.getState().isOnline;

  // Pass 1: detect which months have data & extract base snapshots
  for (const query of queries) {
    const data = query.state.data;
    if (data === undefined) continue;
    detectDataInQuery(userId, query.queryKey, data);
    if (isOnline) {
      extractEntitiesForBaseStore(userId, query.queryKey, data);
    }
  }

  // Pass 2: persist all eligible queries now that monthsWithData is up to date
  for (const query of queries) {
    const data = query.state.data;
    if (data === undefined) continue;
    persistSingleQueryToMMKV(userId, query.queryKey, data, refDate);
  }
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

  // Immediately flush any queries that finished fetching before subscription attached
  flushEligibleCacheToMMKV(userId, queryClient);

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

const PREFETCH_STALE_TIME = 30000;

async function prefetchMonthData(
  queryClient: QueryClient,
  year: number,
  month: number,
  envelopeIds: string[],
  cardIds: string[]
): Promise<void> {
  await Promise.allSettled([
    queryClient.fetchQuery({
      queryKey: ['envelopes', 'with-amount', year, month],
      queryFn: () =>
        apiService.listWithAmount(year, month).then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['graph-analytics-current-envelopes', year, month],
      queryFn: () =>
        apiService
          .listAnalyticsCurrentEnvelopes(year, month)
          .then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['graph-analytics-envelopes-month-overview', year, month],
      queryFn: () =>
        apiService
          .listAnalyticsEnvelopesMonthOverview(year, month)
          .then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['transactions', 'cards-summary', year, month],
      queryFn: () =>
        apiService.getCardsMonthlySummary(year, month).then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['processed-incomes', year, month],
      queryFn: () =>
        apiService
          .processedIncomes(year, month, { page: 0, pageSize: 100 })
          .then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['processed-incomes-total', year, month],
      queryFn: () =>
        apiService.getTotalProcessedIncomes(year, month).then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['debts-summary', month, year],
      queryFn: () =>
        apiService.getDebtSummary(month, year).then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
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
      staleTime: PREFETCH_STALE_TIME,
    }),
    queryClient.fetchQuery({
      queryKey: ['goals-cumulative', year, month],
      queryFn: () =>
        apiService.getGoalsCumulativeAmount(year, month).then((res) => res.data),
      staleTime: PREFETCH_STALE_TIME,
    }),
    ...envelopeIds.map((envId) =>
      queryClient.fetchQuery({
        queryKey: ['transactions', envId, year, month],
        queryFn: () =>
          apiService
            .listTransactionsByEnvelope(envId, year, month, {
              page: 0,
              pageSize: 100,
              orderBy: 'date',
              order: 'desc',
            })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      })
    ),
    ...cardIds.map((cardId) =>
      queryClient.fetchQuery({
        queryKey: ['transactions', 'by-card', cardId, year, month],
        queryFn: () =>
          apiService
            .listTransactionsByCard(cardId, year, month, {
              page: 0,
              pageSize: 100,
              orderBy: 'date',
              order: 'desc',
            })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      })
    ),
  ]);
}

function checkMonthHasAnyData(
  queryClient: QueryClient,
  slot: MonthSlot,
  envelopeIds: string[],
  cardIds: string[],
  processedMonths: Record<string, number[]>
): boolean {
  const yearMonths = processedMonths?.[String(slot.year)];
  if (Array.isArray(yearMonths) && yearMonths.includes(slot.month)) {
    return true;
  }

  const envList = queryClient.getQueryData<any[]>([
    'envelopes',
    'with-amount',
    slot.year,
    slot.month,
  ]);
  if (
    Array.isArray(envList) &&
    envList.some(
      (e: any) =>
        Math.abs(Number(e?.amount ?? 0)) > 0 || Number(e?.used ?? 0) > 0
    )
  ) {
    return true;
  }

  const cardsSummary = queryClient.getQueryData<Record<string, { total: number; count: number }>>([
    'transactions',
    'cards-summary',
    slot.year,
    slot.month,
  ]);
  if (
    cardsSummary &&
    Object.values(cardsSummary).some(
      (v) => Number(v?.count ?? 0) > 0 || Number(v?.total ?? 0) > 0
    )
  ) {
    return true;
  }

  const pending = queryClient.getQueryData<{ data?: any[] }>([
    'upcoming-pending',
    slot.year,
    slot.month,
  ]);
  if (Array.isArray(pending?.data) && pending.data.length > 0) {
    return true;
  }

  const processed = queryClient.getQueryData<{ data?: any[] }>([
    'processed-incomes',
    slot.year,
    slot.month,
  ]);
  if (Array.isArray(processed?.data) && processed.data.length > 0) {
    return true;
  }

  const debtSummary = queryClient.getQueryData<{ totalDebt?: number }>([
    'debts-summary',
    slot.month,
    slot.year,
  ]);
  if (Number(debtSummary?.totalDebt ?? 0) > 0) {
    return true;
  }

  for (const envId of envelopeIds) {
    const txs = queryClient.getQueryData<{ data?: any[] }>([
      'transactions',
      envId,
      slot.year,
      slot.month,
    ]);
    if (Array.isArray(txs?.data) && txs.data.length > 0) {
      return true;
    }
  }

  for (const cardId of cardIds) {
    const txs = queryClient.getQueryData<{ data?: any[] }>([
      'transactions',
      'by-card',
      cardId,
      slot.year,
      slot.month,
    ]);
    if (Array.isArray(txs?.data) && txs.data.length > 0) {
      return true;
    }
  }

  return false;
}

let activePrefetchPromise: Promise<void> | null = null;
let queuedFollowUpPrefetch = false;

export async function prefetchThreeMonthWindow(
  userId: string,
  queryClient: QueryClient,
  refDate: Date = new Date()
): Promise<void> {
  if (!userId || !useOfflineSyncStore.getState().isOnline) {
    return;
  }
  if (activePrefetchPromise) {
    queuedFollowUpPrefetch = true;
    return activePrefetchPromise;
  }

  const run = async () => {
    const win = getThreeMonthWindow(refDate);
    const uniqueYears = Array.from(
      new Set([win.prev.year, win.current.year, win.next.year])
    );

    // 1. Fetch all global datasets + yearly analytics
    const [
      envelopesRes,
      processedMonthsRes,
      creditCardsRes,
      groupsRes,
    ] = await Promise.allSettled([
      queryClient.fetchQuery({
        queryKey: ['envelopes'],
        queryFn: () => apiService.listEnvelopes().then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['processed-incomes', 'months'],
        queryFn: () =>
          apiService.processedIncomesMonth().then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['credit-cards'],
        queryFn: () =>
          apiService
            .listCreditCards({ page: 0, pageSize: 100 })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['groups'],
        queryFn: () => listGroups(),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['incomes'],
        queryFn: () =>
          apiService
            .listIncomes({ page: 0, pageSize: 100 })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['incomes-total'],
        queryFn: () => apiService.listTotalIncomes().then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['fixed-expenses'],
        queryFn: () =>
          apiService
            .listFixedExpenses({ page: 0, pageSize: 100 })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['goals'],
        queryFn: () =>
          apiService
            .listGoals({ page: 0, pageSize: 100 })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['debts'],
        queryFn: () =>
          apiService
            .listDebts({ page: 0, pageSize: 100 })
            .then((res) => res.data),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['group-invitations'],
        queryFn: () => listGroupInvitations(),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['notifications', 0, 30],
        queryFn: () => listNotifications({ page: 0, pageSize: 30 }),
        staleTime: PREFETCH_STALE_TIME,
      }),
      queryClient.fetchQuery({
        queryKey: ['notifications-unread-count'],
        queryFn: async () => {
          const res = await listNotifications({ page: 0, pageSize: 1 });
          return res.unreadCount ?? 0;
        },
        staleTime: PREFETCH_STALE_TIME,
      }),
      ...uniqueYears.map((y) =>
        queryClient.fetchQuery({
          queryKey: ['graph-analytics-envelopes-by-year', y],
          queryFn: () =>
            apiService
              .listAnalyticsEnvelopesByYear(y)
              .then((res) => res.data),
          staleTime: PREFETCH_STALE_TIME,
        })
      ),
    ]);

    const envelopeIds: string[] =
      envelopesRes.status === 'fulfilled' && Array.isArray(envelopesRes.value)
        ? envelopesRes.value.map((e: any) => e.id).filter(Boolean)
        : [];

    const cardIds: string[] =
      creditCardsRes.status === 'fulfilled' &&
      Array.isArray(creditCardsRes.value?.data)
        ? creditCardsRes.value.data.map((c: any) => c.id).filter(Boolean)
        : [];

    const groups: any[] =
      groupsRes.status === 'fulfilled' && Array.isArray(groupsRes.value)
        ? groupsRes.value
        : [];

    // Fetch group splits & transfers for each group
    if (groups.length > 0) {
      await Promise.allSettled(
        groups.flatMap((g) => [
          queryClient.fetchQuery({
            queryKey: ['group-splits', g.id],
            queryFn: () => listGroupSplits(g.id),
            staleTime: PREFETCH_STALE_TIME,
          }),
          queryClient.fetchQuery({
            queryKey: ['group-transfers', g.id],
            queryFn: () => listGroupTransfers(g.id),
            staleTime: PREFETCH_STALE_TIME,
          }),
        ])
      );
    }

    // 2. Eagerly fetch ALL 3 months (current, prev, next) on app open
    await Promise.allSettled([
      prefetchMonthData(
        queryClient,
        win.current.year,
        win.current.month,
        envelopeIds,
        cardIds
      ),
      prefetchMonthData(
        queryClient,
        win.prev.year,
        win.prev.month,
        envelopeIds,
        cardIds
      ),
      prefetchMonthData(
        queryClient,
        win.next.year,
        win.next.month,
        envelopeIds,
        cardIds
      ),
    ]);

    // 3. Mark adjacent months (M-1 and M+1) if ANY dataset has data
    const processedMonths =
      processedMonthsRes.status === 'fulfilled' &&
      processedMonthsRes.value &&
      typeof processedMonthsRes.value === 'object'
        ? (processedMonthsRes.value as Record<string, number[]>)
        : {};

    for (const slot of [win.prev, win.next]) {
      if (
        checkMonthHasAnyData(
          queryClient,
          slot,
          envelopeIds,
          cardIds,
          processedMonths
        )
      ) {
        markMonthHasData(userId, slot.year, slot.month);
      }
    }

    // 4. Flush ALL eligible cached queries to MMKV and prune out-of-window months
    flushEligibleCacheToMMKV(userId, queryClient, refDate);
    pruneOutOfWindowCache(userId, refDate);
  };

  activePrefetchPromise = run().finally(() => {
    activePrefetchPromise = null;
    if (queuedFollowUpPrefetch && useOfflineSyncStore.getState().isOnline) {
      queuedFollowUpPrefetch = false;
      void prefetchThreeMonthWindow(userId, queryClient, refDate);
    }
  });

  return activePrefetchPromise;
}
