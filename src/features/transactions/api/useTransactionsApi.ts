import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import {
  GetAllParams,
  Pagination,
  Transactions,
  TransactionsPost,
  TransactionsUpdateStatus,
} from 'src/types';
import { useOfflineSyncStore } from 'src/offline/store/useOfflineSyncStore';
import {
  adjustEnvelopeAmountOptimistic,
  findTransactionInCache,
  insertTransactionOptimistic,
  removeFromPaginatedQuery,
  runOfflineFirstMutation,
  upsertInPaginatedQuery,
} from 'src/offline/mutations/offlineMutations';
import { generateUuid } from 'src/offline/utils/uuid';

function normalizeGetAllParams(params?: GetAllParams): GetAllParams | undefined {
  if (!params) return undefined;
  const entries = Object.entries(params).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries) as GetAllParams;
}

function filterCachedTransactionsByType(
  cached: Pagination<Transactions> | undefined,
  type?: string
): Pagination<Transactions> | null {
  if (!cached || !Array.isArray(cached.data)) return null;
  if (!type) return cached;
  const filtered = cached.data.filter((tx) => tx.type === type);
  return {
    ...cached,
    data: filtered,
    totalItems: filtered.length,
    totalPages: filtered.length > 0 ? 1 : 0,
  };
}

export function useListTransactionsByEnvelope(
  envelopeId: string,
  year: number,
  month: number,
  params?: GetAllParams
) {
  const queryClient = useQueryClient();
  const cleanParams = normalizeGetAllParams(params);
  const queryKey = cleanParams
    ? ['transactions', envelopeId, year, month, cleanParams]
    : ['transactions', envelopeId, year, month];

  return useQuery({
    queryKey,
    queryFn: () => {
      if (cleanParams?.type && !useOfflineSyncStore.getState().isOnline) {
        const base = queryClient.getQueryData<Pagination<Transactions>>([
          'transactions',
          envelopeId,
          year,
          month,
        ]);
        const filtered = filterCachedTransactionsByType(base, cleanParams.type);
        if (filtered) return filtered;
      }
      return apiService
        .listTransactionsByEnvelope(envelopeId, year, month, {
          page: 0,
          pageSize: 100,
          orderBy: 'date',
          order: 'desc',
          ...cleanParams,
        })
        .then((res) => res.data);
    },
    enabled: !!envelopeId,
  });
}

export function useListTransactionsByCard(
  cardId: string,
  year: number,
  month: number,
  params?: GetAllParams
) {
  const queryClient = useQueryClient();
  const cleanParams = normalizeGetAllParams(params);
  const queryKey = cleanParams
    ? ['transactions', 'by-card', cardId, year, month, cleanParams]
    : ['transactions', 'by-card', cardId, year, month];

  return useQuery({
    queryKey,
    queryFn: () => {
      if (cleanParams?.type && !useOfflineSyncStore.getState().isOnline) {
        const base = queryClient.getQueryData<Pagination<Transactions>>([
          'transactions',
          'by-card',
          cardId,
          year,
          month,
        ]);
        const filtered = filterCachedTransactionsByType(base, cleanParams.type);
        if (filtered) return filtered;
      }
      return apiService
        .listTransactionsByCard(cardId, year, month, {
          page: 0,
          pageSize: 100,
          orderBy: 'date',
          order: 'desc',
          ...cleanParams,
        })
        .then((res) => res.data);
    },
    enabled: !!cardId,
  });
}

export function useCardsMonthlySummary(year: number, month: number) {
  return useQuery({
    queryKey: ['transactions', 'cards-summary', year, month],
    queryFn: () =>
      apiService.getCardsMonthlySummary(year, month).then((res) => res.data),
  });
}

export function useGetUpcomingPendingPayments(year: number, month: number) {
  return useQuery({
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
  });
}

export function useCreateTransactions() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: TransactionsPost) => {
      const id = payload.id ?? generateUuid();
      const entries = Array.isArray(payload.entries)
        ? payload.entries.map((entry) => ({
            ...entry,
            id: entry.id ?? generateUuid(),
          }))
        : undefined;
      const fullPayload: TransactionsPost = { ...payload, id, ...(entries ? { entries } : {}) };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'transactions',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createTransactions(fullPayload),
        optimisticUpdate: () => insertTransactionOptimistic(queryClient, fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.transactions.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message;
      showToast(
        msg === 'transaction.errors.exceeds_envelope_budget'
          ? t('errors.transactions.exceeds_budget')
          : t(msg || 'errors.unexpected'),
        'error'
      );
    },
  });
}

export function useUpdateTransactions() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: Transactions) => {
      const prev = findTransactionInCache(queryClient, payload.id);
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'transactions',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateTransactions(payload),
        optimisticUpdate: () => {
          upsertInPaginatedQuery(queryClient, ['transactions'], payload as any, false);
          upsertInPaginatedQuery(queryClient, ['upcoming-pending'], payload as any, false);
          if (prev) {
            const oldWasDone = prev.status === 'transaction.status.completed';
            const newIsDone = payload.status === 'transaction.status.completed';
            const oldAmt = oldWasDone ? Number(prev.amount ?? 0) : 0;
            const newAmt = newIsDone ? Number(payload.amount ?? 0) : 0;
            const diff = newAmt - oldAmt;
            if (diff !== 0) {
              const delta = payload.type === 'Debit' ? -diff : diff;
              adjustEnvelopeAmountOptimistic(
                queryClient,
                payload.envelopeId,
                payload.referenceYear,
                payload.referenceMonth,
                delta
              );
            }
          }
        },
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.transactions.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message;
      showToast(
        msg === 'transaction.errors.exceeds_envelope_budget'
          ? t('errors.transactions.exceeds_budget')
          : t(msg || 'errors.unexpected'),
        'error'
      );
    },
  });
}

export function useUpdateStatusTransactions() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: TransactionsUpdateStatus) => {
      const prev = findTransactionInCache(queryClient, payload.id);
      const { entries: _ignoredEntries, ...prevWithoutEntries } = (prev || {}) as Record<string, any>;
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'transactions',
        entityId: payload.id,
        action: 'PATCH_STATUS',
        payload: {
          ...prevWithoutEntries,
          ...payload,
        },
        onlineFn: () => apiService.updateStatusTransactions(payload),
        optimisticUpdate: () => {
          if (prev) {
            const updated = { ...prev, status: payload.status };
            upsertInPaginatedQuery(queryClient, ['transactions'], updated, false);
            if (payload.status === 'transaction.status.completed') {
              removeFromPaginatedQuery(queryClient, ['upcoming-pending'], payload.id);
            }
            const oldWasDone = prev.status === 'transaction.status.completed';
            const newIsDone = payload.status === 'transaction.status.completed';
            if (oldWasDone !== newIsDone) {
              const amount = Number(prev.amount ?? 0);
              const sign = prev.type === 'Debit' ? -1 : 1;
              const delta = newIsDone ? sign * amount : -sign * amount;
              adjustEnvelopeAmountOptimistic(
                queryClient,
                prev.envelopeId,
                prev.referenceYear,
                prev.referenceMonth,
                delta
              );
            }
          }
        },
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.transactions.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
        queryClient.invalidateQueries({ queryKey: ['debts'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteTransactions() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const prev = findTransactionInCache(queryClient, id);
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'transactions',
        entityId: id,
        action: 'DELETE',
        payload: prev ? { ...prev } : null,
        onlineFn: () => apiService.deleteTransactions(id),
        optimisticUpdate: () => {
          removeFromPaginatedQuery(queryClient, ['transactions'], id);
          removeFromPaginatedQuery(queryClient, ['upcoming-pending'], id);
          if (prev && prev.status === 'transaction.status.completed') {
            const amount = Number(prev.amount ?? 0);
            const delta = prev.type === 'Debit' ? amount : -amount;
            adjustEnvelopeAmountOptimistic(
              queryClient,
              prev.envelopeId,
              prev.referenceYear,
              prev.referenceMonth,
              delta
            );
          }
        },
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.transactions.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useAddTransactionEntry() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      transactionId: string;
      amount: number | string;
      date: string;
      note?: string;
      status?: string;
      paymentMethod?: string;
      creditCardId?: string;
    }) => apiService.addTransactionEntry(payload),
    onSuccess: () => {
      showToast(t('notifications.transactions.created'), 'success');
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateTransactionEntry() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      transactionId: string;
      entryId: string;
      amount?: number | string;
      date?: string;
      note?: string;
      status?: string;
      paymentMethod?: string;
      creditCardId?: string | null;
    }) => apiService.updateTransactionEntry(payload),
    onSuccess: () => {
      showToast(t('notifications.transactions.updated'), 'success');
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateTransactionEntryStatus() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      transactionId: string;
      entryId: string;
      status: string;
    }) => apiService.updateTransactionEntryStatus(payload),
    onSuccess: () => {
      showToast(t('notifications.transactions.updated'), 'success');
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['debts'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteTransactionEntry() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: (payload: { transactionId: string; entryId: string }) =>
      apiService.deleteTransactionEntry(payload),
    onSuccess: () => {
      showToast(t('notifications.transactions.deleted'), 'success');
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}
