import { QueryClient } from '@tanstack/react-query';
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

/**
 * Executes a mutation online when connected and outbox is clear.
 * When offline (or if outbox already has queued ops, or on network drop),
 * applies optimistic cache updates immediately and queues in MMKV Outbox.
 */
export async function runOfflineFirstMutation<TResult = any>(
  opts: RunOfflineMutationOptions<TResult>
): Promise<RunOfflineMutationOutcome<TResult>> {
  const store = useOfflineSyncStore.getState();
  const shouldQueueDirectly = !store.isOnline || store.outbox.length > 0;

  if (shouldQueueDirectly) {
    opts.optimisticUpdate();
    enqueueOfflineOp(
      opts.entityType,
      opts.entityId,
      opts.action,
      opts.payload,
      opts.parentEntityId,
      opts.monthKey
    );
    return { offline: true };
  }

  try {
    const result = await opts.onlineFn();
    return { offline: false, result };
  } catch (err) {
    if (isNetworkError(err)) {
      useOfflineSyncStore.getState().setOnline(false);
      opts.optimisticUpdate();
      enqueueOfflineOp(
        opts.entityType,
        opts.entityId,
        opts.action,
        opts.payload,
        opts.parentEntityId,
        opts.monthKey
      );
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
      queryClient.setQueryData(q.queryKey, {
        ...prev,
        data: [tx, ...prev.data],
        totalItems: (prev.totalItems ?? prev.data.length) + 1,
      });
    }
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
