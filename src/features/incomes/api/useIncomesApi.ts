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
import {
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
  return useMutation({
    mutationFn: apiService.processAll,
    onSuccess: () => {
      showToast(t('notifications.processed_incomes.created'), 'success');
      queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
      queryClient.invalidateQueries({ queryKey: ['processed-incomes-total'] });
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['upcoming-pending'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-month-overview'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-envelopes-by-year'] });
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
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'processed-incomes',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.processIncome(fullPayload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(
            queryClient,
            ['processed-incomes', Number(payload.year), Number(payload.month)],
            fullPayload as any
          ),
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
