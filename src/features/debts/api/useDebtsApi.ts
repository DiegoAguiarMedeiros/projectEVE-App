import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import { Debts, DebtsPost } from 'src/types';
import {
  removeFromPaginatedQuery,
  runOfflineFirstMutation,
  upsertInPaginatedQuery,
} from 'src/offline/mutations/offlineMutations';
import { generateUuid } from 'src/offline/utils/uuid';

export function useListDebts() {
  return useQuery({
    queryKey: ['debts'],
    queryFn: () => apiService.listDebts({ page: 0, pageSize: 100 }).then((res) => res.data),
  });
}

export function useHasDebts() {
  const { data, isLoading } = useListDebts();
  return {
    hasDebts: (data?.totalItems ?? 0) > 0,
    isLoading,
  };
}

export function useDebtSummary(month: number, year: number) {
  return useQuery({
    queryKey: ['debts-summary', month, year],
    queryFn: () => apiService.getDebtSummary(month, year).then((res) => res.data),
  });
}

export function useCreateDebts() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: DebtsPost) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: DebtsPost = { ...payload, id };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'debts',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createDebts(fullPayload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['debts'], fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.debts.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['debts'] });
        queryClient.invalidateQueries({ queryKey: ['debts-summary'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateDebts() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: Debts) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'debts',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateDebts(payload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['debts'], payload as any, false),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.debts.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['debts'] });
        queryClient.invalidateQueries({ queryKey: ['debts-summary'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteDebts() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'debts',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteDebts(id),
        optimisticUpdate: () => removeFromPaginatedQuery(queryClient, ['debts'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.debts.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['debts'] });
        queryClient.invalidateQueries({ queryKey: ['debts-summary'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}
