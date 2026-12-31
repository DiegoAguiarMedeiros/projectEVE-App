import { QueryClient } from '@tanstack/react-query';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { OutboxOperation, SyncAction, SyncEntityType } from '../types';
import { generateUuid } from '../utils/uuid';
import {
  formatMonthKey,
  getBaseSnapshot,
  persistSingleQueryToMMKV,
} from '../window/WindowCacheManager';

export function isNetworkError(err: any): boolean {
  if (!err) return false;
  if (err.response) return false; // Server replied with HTTP status (4xx/5xx)
  const msg = String(err.message || '').toLowerCase();
  return (
    err.code === 'ERR_NETWORK' ||
    err.code === 'ECONNABORTED' ||
    msg.includes('network error') ||
    msg.includes('timeout') ||
    msg.includes('failed to fetch') ||
    msg.includes('offline')
  );
}

export interface RunOfflineMutationOptions<TResult = any> {
  queryClient: QueryClient;
  entityType: SyncEntityType;
  entityId: string;
  parentEntityId?: string;
  action: SyncAction;
  payload: Record<string, any> | null;
  monthKey?: string;
  onlineFn: () => Promise<TResult>;
  optimisticUpdate: () => void;
}

export interface RunOfflineMutationOutcome<TResult = any> {
  offline: boolean;
  result?: TResult;
}

function getEffectiveMonthKey(
  payload: Record<string, any> | null,
  explicit?: string
): string | undefined {
  if (explicit) return explicit;
  if (!payload) return undefined;
  const y = Number(payload.referenceYear ?? payload.year);
  const m = Number(payload.referenceMonth ?? payload.month);
  if (Number.isInteger(y) && y >= 1970 && Number.isInteger(m) && m >= 1 && m <= 12) {
    return formatMonthKey(y, m);
  }
  if (typeof payload.date === 'string') {
    const match = payload.date.match(/^(\d{4})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}`;
  }
  return undefined;
}

function enqueueOfflineOp(
  entityType: SyncEntityType,
  entityId: string,
  action: SyncAction,
  payload: Record<string, any> | null,
  parentEntityId?: string,
  monthKey?: string
): void {
  const store = useOfflineSyncStore.getState();
  const userId = store.activeUserId;
  const base =
    action !== 'CREATE' && userId ? getBaseSnapshot(userId, entityId) : null;

  const op: OutboxOperation = {
    opId: generateUuid(),
    entityType,
    entityId,
    parentEntityId,
    action,
    baseVersion: base?.version ?? (payload?.version != null ? Number(payload.version) : null),
    baseSnapshot: base?.snapshot ?? null,
    payload,
    clientTimestamp: Date.now(),
    monthKey: getEffectiveMonthKey(payload, monthKey),
  };

  store.enqueueOperation(op);
}

export function enqueueOfflineMutationOp(params: {
  entityType: SyncEntityType;
  entityId: string;
  action: SyncAction;
  payload: Record<string, any> | null;
  parentEntityId?: string;
  monthKey?: string;
}): void {
  enqueueOfflineOp(
    params.entityType,
    params.entityId,
    params.action,
    params.payload,
    params.parentEntityId,
    params.monthKey
  );
}

/**
 * Executes a mutation online when connected and outbox is clear.
 * When offline (or if outbox already has queued ops, or on network drop),
 * queues in MMKV Outbox first (so outboxMonths includes the month key)
 * and applies optimistic cache updates immediately.
 */
export async function runOfflineFirstMutation<TResult = any>(
  opts: RunOfflineMutationOptions<TResult>
): Promise<RunOfflineMutationOutcome<TResult>> {
  const store = useOfflineSyncStore.getState();
  const shouldQueueDirectly = !store.isOnline || store.outbox.length > 0;

  if (shouldQueueDirectly) {
    enqueueOfflineOp(
      opts.entityType,
      opts.entityId,
      opts.action,
      opts.payload,
      opts.parentEntityId,
      opts.monthKey
    );
    opts.optimisticUpdate();
    return { offline: true };
  }

  try {
    const result = await opts.onlineFn();
    return { offline: false, result };
  } catch (err) {
    if (isNetworkError(err)) {
      useOfflineSyncStore.getState().setOnline(false);
      enqueueOfflineOp(
        opts.entityType,
        opts.entityId,
        opts.action,
        opts.payload,
        opts.parentEntityId,
        opts.monthKey
      );
      opts.optimisticUpdate();
      return { offline: true };
    }
    throw err;
  }
}

// ─── Optimistic Cache Helpers ─────────────────────────────────────────────────

function persistUpdatedQueries(
  queryClient: QueryClient,
  rootKey: string
): void {
  const userId = useOfflineSyncStore.getState().activeUserId;
  if (!userId) return;
  const queries = queryClient.getQueryCache().findAll({ queryKey: [rootKey] });
  for (const q of queries) {
    if (q.state.data !== undefined) {
      persistSingleQueryToMMKV(userId, q.queryKey, q.state.data);
    }
  }
}

export function adjustEnvelopeAmountOptimistic(
  queryClient: QueryClient,
  envelopeId: string | undefined,
  year: number | undefined,
  month: number | undefined,
  deltaAmount: number
): void {
  if (!envelopeId || !deltaAmount) return;
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: ['envelopes', 'with-amount'] });

  for (const q of queries) {
    const qYear = Number(q.queryKey[2]);
    const qMonth = Number(q.queryKey[3]);
    if (year && month && (qYear !== year || qMonth !== month)) continue;
    const list = q.state.data as any[] | undefined;
    if (!Array.isArray(list)) continue;
    const updated = list.map((env) => {
      if (env.id !== envelopeId) return env;
      const nextAmount = Number((Number(env.amount ?? 0) + deltaAmount).toFixed(2));
      return { ...env, amount: nextAmount };
    });
    queryClient.setQueryData(q.queryKey, updated);
  }
  persistUpdatedQueries(queryClient, 'envelopes');
}

export function upsertInPaginatedQuery(
  queryClient: QueryClient,
  queryKeyPrefix: unknown[],
  item: Record<string, any> & { id: string },
  prepend = true
): void {
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeyPrefix });

  for (const q of queries) {
    const prev = q.state.data as { data: any[]; totalItems?: number } | undefined;
    if (!prev || !Array.isArray(prev.data)) continue;
    const idx = prev.data.findIndex((row) => row.id === item.id);
    if (idx >= 0) {
      const nextData = [...prev.data];
      nextData[idx] = { ...nextData[idx], ...item };
      queryClient.setQueryData(q.queryKey, { ...prev, data: nextData });
    } else if (prepend) {
      queryClient.setQueryData(q.queryKey, {
        ...prev,
        data: [item, ...prev.data],
        totalItems: (prev.totalItems ?? prev.data.length) + 1,
      });
    }
  }
  persistUpdatedQueries(queryClient, String(queryKeyPrefix[0]));
}

export function removeFromPaginatedQuery(
  queryClient: QueryClient,
  queryKeyPrefix: unknown[],
  entityId: string
): void {
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeyPrefix });

  for (const q of queries) {
    const prev = q.state.data as { data: any[]; totalItems?: number } | undefined;
    if (!prev || !Array.isArray(prev.data)) continue;
    const exists = prev.data.some((row) => row.id === entityId);
    if (!exists) continue;
    queryClient.setQueryData(q.queryKey, {
      ...prev,
      data: prev.data.filter((row) => row.id !== entityId),
      totalItems: Math.max(0, (prev.totalItems ?? prev.data.length) - 1),
    });
  }
  persistUpdatedQueries(queryClient, String(queryKeyPrefix[0]));
}

export function upsertInArrayQuery(
  queryClient: QueryClient,
  queryKeyPrefix: unknown[],
  item: Record<string, any> & { id: string }
): void {
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeyPrefix });

  for (const q of queries) {
    const prev = q.state.data as any[] | undefined;
    if (!Array.isArray(prev)) continue;
    const idx = prev.findIndex((row) => row.id === item.id);
    if (idx >= 0) {
      const next = [...prev];
      next[idx] = { ...next[idx], ...item };
      queryClient.setQueryData(q.queryKey, next);
    } else {
      queryClient.setQueryData(q.queryKey, [...prev, item]);
    }
  }
  persistUpdatedQueries(queryClient, String(queryKeyPrefix[0]));
}

export function removeFromArrayQuery(
  queryClient: QueryClient,
  queryKeyPrefix: unknown[],
  entityId: string
): void {
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeyPrefix });

  for (const q of queries) {
    const prev = q.state.data as any[] | undefined;
    if (!Array.isArray(prev)) continue;
    queryClient.setQueryData(
      q.queryKey,
      prev.filter((row) => row.id !== entityId)
    );
  }
  persistUpdatedQueries(queryClient, String(queryKeyPrefix[0]));
}

export function findTransactionInCache(
  queryClient: QueryClient,
  txId: string
): any | null {
  const queries = queryClient
    .getQueryCache()
    .findAll({ queryKey: ['transactions'] });
  for (const q of queries) {
    const data = q.state.data as { data?: any[] } | undefined;
    if (!Array.isArray(data?.data)) continue;
    const found = data.data.find((tx) => tx.id === txId);
    if (found) return found;
  }
  return null;
}

export function insertTransactionOptimistic(
  queryClient: QueryClient,
  tx: Record<string, any> & { id: string }
): void {
  const envQueries = queryClient
    .getQueryCache()
    .findAll({ queryKey: ['transactions'] });

  const txYear = Number(tx.referenceYear);
  const txMonth = Number(tx.referenceMonth);
  let insertedIntoEnvelope = false;

  for (const q of envQueries) {
    const prev = q.state.data as { data?: any[]; totalItems?: number } | undefined;
    if (!prev || !Array.isArray(prev.data)) continue;

    // By card
    if (q.queryKey[1] === 'by-card') {
      const cardId = String(q.queryKey[2]);
      const qYear = Number(q.queryKey[3]);
      const qMonth = Number(q.queryKey[4]);
      if (
        tx.creditCardId === cardId &&
        (!txYear || qYear === txYear) &&
        (!txMonth || qMonth === txMonth)
      ) {
        queryClient.setQueryData(q.queryKey, {
          ...prev,
          data: [tx, ...prev.data],
          totalItems: (prev.totalItems ?? prev.data.length) + 1,
        });
      }
      continue;
    }

    // By envelope
    const envId = String(q.queryKey[1]);
    const qYear = Number(q.queryKey[2]);
    const qMonth = Number(q.queryKey[3]);
    if (
      tx.envelopeId === envId &&
      (!txYear || qYear === txYear) &&
      (!txMonth || qMonth === txMonth)
    ) {
      insertedIntoEnvelope = true;
      queryClient.setQueryData(q.queryKey, {
        ...prev,
        data: [tx, ...prev.data],
        totalItems: (prev.totalItems ?? prev.data.length) + 1,
      });
    }
  }

  if (!insertedIntoEnvelope && tx.envelopeId && txYear && txMonth) {
    queryClient.setQueryData(['transactions', tx.envelopeId, txYear, txMonth], {
      data: [tx],
      totalItems: 1,
      totalPages: 1,
      currentPage: 0,
    });
  }

  // Update cards summary if credit card transaction
  if (tx.creditCardId && txYear && txMonth) {
    const summaryKey = ['transactions', 'cards-summary', txYear, txMonth];
    const prevSummary =
      (queryClient.getQueryData(summaryKey) as Record<
        string,
        { total: number; count: number }
      >) || {};
    const cur = prevSummary[tx.creditCardId] || { total: 0, count: 0 };
    queryClient.setQueryData(summaryKey, {
      ...prevSummary,
      [tx.creditCardId]: {
        total: Number((cur.total + Number(tx.amount ?? 0)).toFixed(2)),
        count: cur.count + 1,
      },
    });
  }

  // Update upcoming-pending if pending
  if (tx.status === 'transaction.status.pending' && txYear && txMonth) {
    upsertInPaginatedQuery(queryClient, ['upcoming-pending', txYear, txMonth], tx, true);
  }

  // Adjust envelope balance if completed
  if (tx.status === 'transaction.status.completed') {
    const amount = Number(tx.amount ?? 0);
    const delta = tx.type === 'Debit' ? -amount : amount;
    adjustEnvelopeAmountOptimistic(queryClient, tx.envelopeId, txYear, txMonth, delta);
  }

  persistUpdatedQueries(queryClient, 'transactions');
}

function distributeCentsByPercentages(
  totalCents: number,
  targets: Array<{ id: string; percentage: number }>
): Map<string, number> {
  const result = new Map<string, number>();
  if (totalCents <= 0 || targets.length === 0) return result;

  const positiveTargets = targets.filter((t) => t.percentage > 0);
  if (positiveTargets.length === 0) return result;

  const rawAllocations = positiveTargets.map((t, index) => {
    const exact = (totalCents * t.percentage) / 100;
    const floored = Math.floor(exact);
    return {
      id: t.id,
      index,
      floored,
      remainder: exact - floored,
    };
  });

  let remainder = totalCents - rawAllocations.reduce((sum, a) => sum + a.floored, 0);
  const sorted = [...rawAllocations].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  for (let i = 0; i < sorted.length && remainder > 0; i++) {
    sorted[i].floored += 1;
    remainder -= 1;
  }

  for (const a of sorted) {
    if (a.floored > 0) {
      result.set(a.id, a.floored);
    }
  }
  return result;
}

export function applyProcessedIncomeOptimistic(
  queryClient: QueryClient,
  items: Array<
    Record<string, any> & {
      id: string;
      year: number | string;
      month: number | string;
      totalIncomeProcessed: number | string;
      isSplitted?: boolean;
      envelopeId?: string;
    }
  >
): void {
  if (!Array.isArray(items) || items.length === 0) return;

  const byMonth = new Map<string, { year: number; month: number; items: typeof items }>();
  for (const item of items) {
    const y = Number(item.year);
    const m = Number(item.month);
    if (!Number.isInteger(y) || y < 1970 || !Number.isInteger(m) || m < 1 || m > 12) {
      continue;
    }
    const key = formatMonthKey(y, m);
    const group = byMonth.get(key) ?? { year: y, month: m, items: [] };
    group.items.push(item);
    byMonth.set(key, group);
  }

  if (byMonth.size === 0) return;

  const monthsQueryKey = ['processed-incomes', 'months'];
  const prevMonths =
    (queryClient.getQueryData<Record<number, number[]>>(monthsQueryKey) ?? {});
  const nextMonths: Record<number, number[]> = { ...prevMonths };

  const selectedState = useSelectedMonthYearStore.getState();

  for (const { year, month, items: monthItems } of byMonth.values()) {
    // 1. Update ['processed-incomes', 'months']
    const existingForYear = Array.isArray(nextMonths[year]) ? [...nextMonths[year]] : [];
    if (!existingForYear.includes(month)) {
      existingForYear.push(month);
      existingForYear.sort((a, b) => a - b);
    }
    nextMonths[year] = existingForYear;

    if (selectedState.year === year && selectedState.month === month) {
      selectedState.setHasMonthProcessed(true);
    }

    // 2. Ensure & update ['processed-incomes', year, month]
    const listKey = ['processed-incomes', year, month];
    const prevList = queryClient.getQueryData<{
      data: any[];
      totalItems?: number;
      totalPages?: number;
      currentPage?: number;
    }>(listKey);
    const nextData = Array.isArray(prevList?.data) ? [...prevList.data] : [];
    for (const item of monthItems) {
      const idx = nextData.findIndex((row) => row.id === item.id);
      if (idx >= 0) {
        nextData[idx] = { ...nextData[idx], ...item };
      } else {
        nextData.unshift(item);
      }
    }
    queryClient.setQueryData(listKey, {
      data: nextData,
      totalItems: Math.max(prevList?.totalItems ?? 0, nextData.length),
      totalPages: nextData.length > 0 ? Math.max(prevList?.totalPages ?? 1, 1) : 0,
      currentPage: prevList?.currentPage ?? 0,
    });

    // 3. Update ['processed-incomes-total', year, month]
    const totalKey = ['processed-incomes-total', year, month];
    const prevTotalObj = queryClient.getQueryData<{ total?: number }>(totalKey);
    const addedIncomeCents = monthItems.reduce(
      (sum, it) => sum + Math.round(Number(it.totalIncomeProcessed ?? 0) * 100),
      0
    );
    queryClient.setQueryData(totalKey, {
      total: Number((((prevTotalObj?.total ?? 0) * 100 + addedIncomeCents) / 100).toFixed(2)),
    });

    // 4. Seed & allocate ['envelopes', 'with-amount', year, month]
    const envWithAmountKey = ['envelopes', 'with-amount', year, month];
    const existingMonthlyEnvs = queryClient.getQueryData<any[]>(envWithAmountKey);
    const baseEnvs = queryClient.getQueryData<any[]>(['envelopes']) ?? [];
    const workingEnvs: any[] =
      Array.isArray(existingMonthlyEnvs) && existingMonthlyEnvs.length > 0
        ? existingMonthlyEnvs.map((e) => ({ ...e }))
        : baseEnvs.map((e) => ({
            ...e,
            amount: 0,
            used: 0,
          }));

    const allocatedCentsByEnv = new Map<string, number>();
    const fixedGrantedCentsByEnv = new Map<string, number>();

    const addAlloc = (envId: string, cents: number) => {
      if (cents <= 0) return;
      allocatedCentsByEnv.set(envId, (allocatedCentsByEnv.get(envId) ?? 0) + cents);
    };

    for (const item of monthItems) {
      const itemCents = Math.round(Number(item.totalIncomeProcessed ?? 0) * 100);
      if (itemCents <= 0) continue;

      if (item.isSplitted === false && item.envelopeId) {
        addAlloc(String(item.envelopeId), itemCents);
        continue;
      }

      if (workingEnvs.length === 0) continue;

      const otherEnvelopes = workingEnvs.filter((e) => e.name !== 'debts');
      let availableCents = itemCents;

      // Fixed envelopes (mirroring backend Create.ts)
      const fixedEnvelopes = otherEnvelopes.filter(
        (e) => e.allocationType === 'fixed' && Number(e.fixedAmount ?? 0) > 0
      );
      for (const fixedEnv of fixedEnvelopes) {
        if (availableCents <= 0) break;
        const targetCents = Math.round(Number(fixedEnv.fixedAmount) * 100);
        const alreadyGranted = fixedGrantedCentsByEnv.get(fixedEnv.id) ?? 0;
        const remainingNeeded = Math.max(0, targetCents - alreadyGranted);
        const grant = Math.min(availableCents, remainingNeeded);
        if (grant > 0) {
          fixedGrantedCentsByEnv.set(fixedEnv.id, alreadyGranted + grant);
          addAlloc(fixedEnv.id, grant);
          availableCents = Math.max(0, availableCents - grant);
        }
      }

      // Percentage distribution with unallocated remainder routed to goals
      const totalAllocatedPercentage = workingEnvs.reduce((sum, e) => {
        if (e.name !== 'debts' && e.allocationType === 'fixed') return sum;
        return sum + Number(e.percentage ?? 0);
      }, 0);
      const unallocatedPercentage = Math.max(0, 100 - totalAllocatedPercentage);

      const percentageTargets = otherEnvelopes
        .filter((e) => e.allocationType !== 'fixed' || e.name === 'goals')
        .map((e) => {
          const basePct = e.allocationType === 'fixed' ? 0 : Number(e.percentage ?? 0);
          const effectivePct =
            e.name === 'goals' && unallocatedPercentage > 0
              ? basePct + unallocatedPercentage
              : basePct;
          return {
            id: String(e.id),
            percentage: effectivePct,
          };
        });

      const pctMap = distributeCentsByPercentages(availableCents, percentageTargets);
      for (const [envId, cents] of pctMap.entries()) {
        addAlloc(envId, cents);
      }
    }

    const updatedEnvs = workingEnvs.map((env) => {
      const addCents = allocatedCentsByEnv.get(String(env.id)) ?? 0;
      if (addCents === 0) return env;
      const nextCents = Math.round(Number(env.amount ?? 0) * 100) + addCents;
      return {
        ...env,
        amount: Number((nextCents / 100).toFixed(2)),
      };
    });

    if (updatedEnvs.length > 0) {
      queryClient.setQueryData(envWithAmountKey, updatedEnvs);
    }

    // 5. Seed empty transaction lists and upcoming-pending so EnvelopesScreen works offline
    for (const env of updatedEnvs) {
      const txKey = ['transactions', env.id, year, month];
      if (queryClient.getQueryData(txKey) === undefined) {
        queryClient.setQueryData(txKey, {
          data: [],
          totalItems: 0,
          totalPages: 0,
          currentPage: 0,
        });
      }
    }
    const upcomingKey = ['upcoming-pending', year, month];
    if (queryClient.getQueryData(upcomingKey) === undefined) {
      queryClient.setQueryData(upcomingKey, {
        data: [],
        totalItems: 0,
        totalPages: 0,
        currentPage: 0,
      });
    }

    // 6. Update Dashboard overview cards & donut chart
    const goalsEnv = updatedEnvs.find((e) => e.name === 'goals');
    const addedGoalsCents = goalsEnv
      ? allocatedCentsByEnv.get(String(goalsEnv.id)) ?? 0
      : 0;
    const overviewKey = ['graph-analytics-envelopes-month-overview', year, month];
    const prevOverview = queryClient.getQueryData<
      Array<{ title: string; total: number; icon: string; color: string }>
    >(overviewKey);

    const prevIncomes =
      prevOverview?.find((c) => c.title === 'incomes')?.total ?? 0;
    const prevGoals = prevOverview?.find((c) => c.title === 'goals')?.total ?? 0;
    const prevExpenses =
      prevOverview?.find((c) => c.title === 'expenses')?.total ?? 0;

    const nextIncomes = Number(
      ((Math.round(prevIncomes * 100) + addedIncomeCents) / 100).toFixed(2)
    );
    const nextGoals = Number(
      ((Math.round(prevGoals * 100) + addedGoalsCents) / 100).toFixed(2)
    );
    const nextBalance = Number((nextIncomes - prevExpenses - nextGoals).toFixed(2));

    queryClient.setQueryData(overviewKey, [
      { title: 'incomes', total: nextIncomes, icon: 'CallMadeIcon', color: 'primary' },
      { title: 'goals', total: nextGoals, icon: 'SavingsIcon', color: 'info' },
      { title: 'expenses', total: prevExpenses, icon: 'SouthEastIcon', color: 'error' },
      { title: 'balance', total: nextBalance, icon: 'AttachMoneyIcon', color: 'success' },
    ]);

    if (updatedEnvs.length > 0) {
      const currentEnvelopesKey = ['graph-analytics-current-envelopes', year, month];
      queryClient.setQueryData(currentEnvelopesKey, {
        labels: updatedEnvs.map((e) => e.name),
        colors: updatedEnvs.map((e) => e.color || '#1877F2'),
        values: updatedEnvs.map((e) => Number(e.amount ?? 0)),
        subValues: updatedEnvs.map((e) => {
          const amt = Number(e.amount ?? 0);
          const used = Number(e.used ?? 0);
          const total = amt + used;
          return total > 0 ? Math.round((used / total) * 100) : 0;
        }),
        pureValues: updatedEnvs.map((e) => Number(e.amount ?? 0)),
      });
    }
  }

  queryClient.setQueryData(monthsQueryKey, nextMonths);

  persistUpdatedQueries(queryClient, 'processed-incomes');
  persistUpdatedQueries(queryClient, 'processed-incomes-total');
  persistUpdatedQueries(queryClient, 'envelopes');
  persistUpdatedQueries(queryClient, 'transactions');
  persistUpdatedQueries(queryClient, 'upcoming-pending');
  persistUpdatedQueries(queryClient, 'graph-analytics-envelopes-month-overview');
  persistUpdatedQueries(queryClient, 'graph-analytics-current-envelopes');
}
