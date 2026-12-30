import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import {
  CreditCards,
  CreditCardsPost,
  FixedExpenses,
  FixedExpensesPost,
} from 'src/types';
import {
  removeFromPaginatedQuery,
  runOfflineFirstMutation,
  upsertInPaginatedQuery,
} from 'src/offline/mutations/offlineMutations';
import { generateUuid } from 'src/offline/utils/uuid';

export function useListFixedExpenses() {
  return useQuery({
    queryKey: ['fixed-expenses'],
    queryFn: () =>
      apiService.listFixedExpenses({ page: 0, pageSize: 100 }).then((res) => res.data),
  });
}

export function useCreateFixedExpenses() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: FixedExpensesPost) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: FixedExpensesPost = { ...payload, id };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'fixed-expenses',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createFixedExpenses(fullPayload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['fixed-expenses'], fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.fixed_expenses.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['fixed-expenses'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateFixedExpenses() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: FixedExpenses) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'fixed-expenses',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateFixedExpenses(payload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['fixed-expenses'], payload as any, false),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.fixed_expenses.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['fixed-expenses'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteFixedExpenses() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'fixed-expenses',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteFixedExpenses(id),
        optimisticUpdate: () =>
          removeFromPaginatedQuery(queryClient, ['fixed-expenses'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.fixed_expenses.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['fixed-expenses'] });
        queryClient.invalidateQueries({ queryKey: ['envelopes'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useListCreditCards() {
  return useQuery({
    queryKey: ['credit-cards'],
    queryFn: () =>
      apiService.listCreditCards({ page: 0, pageSize: 100 }).then((res) => res.data),
  });
}

export function useCreateCreditCards() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: CreditCardsPost) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: CreditCardsPost = { ...payload, id };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'credit-cards',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createCreditCards(fullPayload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['credit-cards'], fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.credit_cards.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateCreditCards() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: CreditCards) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'credit-cards',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateCreditCards(payload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['credit-cards'], payload as any, false),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.credit_cards.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteCreditCards() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'credit-cards',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteCreditCards(id),
        optimisticUpdate: () =>
          removeFromPaginatedQuery(queryClient, ['credit-cards'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.credit_cards.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}
