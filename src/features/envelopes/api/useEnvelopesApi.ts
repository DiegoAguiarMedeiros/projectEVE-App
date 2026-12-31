import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import { Envelopes, EnvelopesPost } from 'src/types';
import {
  removeFromArrayQuery,
  runOfflineFirstMutation,
  upsertInArrayQuery,
} from 'src/offline/mutations/offlineMutations';
import { generateUuid } from 'src/offline/utils/uuid';

export function useListEnvelopes() {
  return useQuery({
    queryKey: ['envelopes'],
    queryFn: () => apiService.listEnvelopes().then((res) => res.data),
  });
}

export function useListEnvelopesWithAmount(year: number, month: number, enabled = true) {
  return useQuery({
    queryKey: ['envelopes', 'with-amount', year, month],
    queryFn: () => apiService.listWithAmount(year, month).then((res) => res.data),
    enabled,
  });
}

export function useCreateEnvelopes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: EnvelopesPost) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: EnvelopesPost = { ...payload, id };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'envelopes',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createEnvelopes(fullPayload),
        optimisticUpdate: () =>
          upsertInArrayQuery(queryClient, ['envelopes'], fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.envelopes.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'notifications.envelopes.error_create';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateEnvelopes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: Envelopes) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'envelopes',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateEnvelopes(payload),
        optimisticUpdate: () =>
          upsertInArrayQuery(queryClient, ['envelopes'], payload as any),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.envelopes.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'notifications.envelopes.error_update';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteEnvelopes() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'envelopes',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteEnvelopes(id),
        optimisticUpdate: () => removeFromArrayQuery(queryClient, ['envelopes'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.envelopes.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'notifications.envelopes.error_delete';
      showToast(t(msg), 'error');
    },
  });
}

export function useTransferBalance() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: apiService.transferEnvelopeBalance,
    onSuccess: () => {
      showToast(t('notifications.envelopes.transfer_success'), 'success');
      queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      queryClient.invalidateQueries({ queryKey: ['processed-incomes'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['graph-analytics-current-envelopes'] });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'notifications.envelopes.error_transfer';
      showToast(t(msg), 'error');
    },
  });
}
