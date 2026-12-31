import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import {
  Incomes,
  IncomesPost,
  ProcessedIncomes,
  ProcessedIncomesPayload,
} from 'src/types';
import { useIncomeStore } from 'src/store/useIncomeStore';
import { useOfflineSyncStore } from 'src/offline/store/useOfflineSyncStore';
import { formatMonthKey } from 'src/offline/window/WindowCacheManager';
import {
  applyProcessedIncomeOptimistic,
  enqueueOfflineMutationOp,
  isNetworkError,
  removeFromPaginatedQuery,
  runOfflineFirstMutation,
  upsertInPaginatedQuery,
} from 'src/offline/mutations/offlineMutations';
import { generateUuid } from 'src/offline/utils/uuid';

export function useListIncomes() {
  return useQuery({
    queryKey: ['incomes'],
    queryFn: () =>
      apiService.listIncomes({ page: 0, pageSize: 100 }).then((res) => res.data),
  });
}

export function useTotalIncomes() {
  return useQuery({
    queryKey: ['incomes-total'],
    queryFn: () => apiService.listTotalIncomes().then((res) => res.data),
  });
}

export function useCreateIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: IncomesPost) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: IncomesPost = { ...payload, id };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'incomes',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createIncomes(fullPayload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['incomes'], fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.incomes.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['incomes'] });
        queryClient.invalidateQueries({ queryKey: ['incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: Incomes) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'incomes',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateIncomes(payload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['incomes'], payload as any, false),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.incomes.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['incomes'] });
        queryClient.invalidateQueries({ queryKey: ['incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'incomes',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteIncomes(id),
        optimisticUpdate: () => removeFromPaginatedQuery(queryClient, ['incomes'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.incomes.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['incomes'] });
        queryClient.invalidateQueries({ queryKey: ['incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useProcessedIncomesMonth() {
  return useQuery({
    queryKey: ['processed-incomes', 'months'],
    queryFn: () => apiService.processedIncomesMonth().then((res) => res.data),
  });
}

export function useProcessedIncomes(year: number, month: number) {
  return useQuery({
    queryKey: ['processed-incomes', year, month],
    queryFn: () =>
      apiService
        .processedIncomes(year, month, { page: 0, pageSize: 100 })
        .then((res) => res.data),
  });
}

export function useTotalProcessedIncomes(year: number, month: number) {
  return useQuery({
    queryKey: ['processed-incomes-total', year, month],
    queryFn: () => apiService.getTotalProcessedIncomes(year, month).then((res) => res.data),
  });
}

export function useProcessAllIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();

  const processMonthLocally = (year: number, month: number) => {
    const cachedIncomes =
      queryClient.getQueryData<{ data?: Incomes[] }>(['incomes'])?.data ?? [];
    const fallbackIncome = useIncomeStore.getState().income;
    const maxDay = new Date(year, month, 0).getDate();
    const defaultDay = Math.min(new Date().getDate(), maxDay);

    const items: ProcessedIncomes[] =
      cachedIncomes.length > 0
        ? cachedIncomes.map((income) => ({
            id: generateUuid(),
            description: income.description,
            year: String(year),
            month: String(month),
            day: String(Math.min(Number(income.paymentDay) || defaultDay, maxDay)),
            totalIncomeProcessed: String(income.amount),
            isSplitted: true,
          }))
        : fallbackIncome > 0
        ? [
            {
              id: generateUuid(),
              description: t('incomes.default_salary', 'Salário'),
              year: String(year),
              month: String(month),
              day: String(defaultDay),
              totalIncomeProcessed: String(fallbackIncome),
              isSplitted: true,
            },
          ]
        : [];

    if (items.length === 0) {
      const error: any = new Error('errors.processed_incomes.no_incomes');
      error.response = { data: { message: 'errors.processed_incomes.no_incomes' } };
      throw error;
    }

    const monthKey = formatMonthKey(year, month);
    for (const item of items) {
      enqueueOfflineMutationOp({
        entityType: 'processed-incomes',
        entityId: item.id,
        action: 'CREATE',
        payload: {
          ...item,
          year: Number(year),
          month: Number(month),
          day: Number(item.day),
          totalIncomeProcessed: Number(item.totalIncomeProcessed),
        },
        monthKey,
      });
    }

    applyProcessedIncomeOptimistic(queryClient, items);
    return { offline: true };
  };

  return useMutation({
    mutationFn: async (payload: { month: number; year: number }) => {
      const store = useOfflineSyncStore.getState();
      if (!store.isOnline || store.outbox.length > 0) {
        return processMonthLocally(payload.year, payload.month);
      }

      try {
        await apiService.processAll(payload);
        return { offline: false };
      } catch (err) {
        if (isNetworkError(err)) {
          useOfflineSyncStore.getState().setOnline(false);
          return processMonthLocally(payload.year, payload.month);
        }
        throw err;
      }
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.processed_incomes.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
        queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-by-year'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useCreateProcessedIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: ProcessedIncomesPayload) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: ProcessedIncomesPayload = { ...payload, id };
      const y = Number(payload.year);
      const m = Number(payload.month);
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'processed-incomes',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        monthKey:
          Number.isInteger(y) && Number.isInteger(m)
            ? formatMonthKey(y, m)
            : undefined,
        onlineFn: () => apiService.processIncome(fullPayload),
        optimisticUpdate: () =>
          applyProcessedIncomeOptimistic(queryClient, [fullPayload as any]),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.processed_incomes.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
        queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-by-year'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateProcessedIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: ProcessedIncomes) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'processed-incomes',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateProcessedIncomes(payload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(
            queryClient,
            ['processed-incomes', Number(payload.year), Number(payload.month)],
            payload as any,
            false
          ),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.processed_incomes.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
        queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
        queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-by-year'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteProcessedIncomes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'processed-incomes',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteProcessedIncome(id),
        optimisticUpdate: () =>
          removeFromPaginatedQuery(queryClient, ['processed-incomes'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.processed_incomes.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
        queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteProcessedIncomesByMonth() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      apiService.deleteProcessedIncomesByMonth(year, month),
    onSuccess: () => {
      showToast(t('notifications.processed_incomes.deleted_month'), 'success');
      queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
      queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['debts'] });
    },
    onError: () => {
      showToast(t('notifications.processed_incomes.error_delete_month'), 'error');
    },
  });
}

export function useReprocessMonth() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      apiService.reprocessMonth({ year, month }),
    onSuccess: () => {
      showToast(t('notifications.processed_incomes.reprocessed_month'), 'success');
      queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
      queryClient.invalidateQueries({ queryKey: ['processed-incomes-month'] });
      queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['debts'] });
      queryClient.invalidateQueries({ queryKey: ['goals-cumulative'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-by-year'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'notifications.processed_incomes.error_reprocess_month';
      showToast(t(msg), 'error');
    },
  });
}
