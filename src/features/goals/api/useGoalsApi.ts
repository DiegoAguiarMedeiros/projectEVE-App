import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import { Goals, GoalsPost } from 'src/types';
import {
  removeFromPaginatedQuery,
  runOfflineFirstMutation,
  upsertInPaginatedQuery,
} from 'src/offline/mutations/offlineMutations';
import { generateUuid } from 'src/offline/utils/uuid';
import {
  useListEnvelopes,
} from 'src/features/envelopes/api/useEnvelopesApi';
import { useTotalProcessedIncomes } from 'src/features/incomes/api/useIncomesApi';

export function useListGoals() {
  return useQuery({
    queryKey: ['goals'],
    queryFn: () => apiService.listGoals({ page: 0, pageSize: 100 }).then((res) => res.data),
  });
}

export function useHasGoals(_year?: number, _month?: number) {
  const { data: baseEnvelopes, isLoading } = useListEnvelopes();
  const goalsEnvelope = baseEnvelopes?.find((e) => e.name === 'goals');
  return {
    hasGoals: (goalsEnvelope?.percentage ?? 0) > 0,
    goalsEnvelope,
    isLoading,
  };
}

export function useGoalsCumulativeAmount(year: number, month: number) {
  return useQuery({
    queryKey: ['goals-cumulative', year, month],
    queryFn: () => apiService.getGoalsCumulativeAmount(year, month).then((res) => res.data),
  });
}

export function useEffectiveGoalsCumulative(year: number, month: number): number {
  const { data: cumulativeTotal = 0 } = useGoalsCumulativeAmount(year, month);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const { data: currentCumulativeTotal = 0 } = useGoalsCumulativeAmount(currentYear, currentMonth);
  const { data: envelopes } = useListEnvelopes();
  const { data: currentProcessedIncome } = useTotalProcessedIncomes(currentYear, currentMonth);
  const { data: selectedProcessedIncome } = useTotalProcessedIncomes(year, month);

  const goalsEnvelope = envelopes?.find((e) => e.name === 'goals');
  const monthlyContribution =
    goalsEnvelope?.allocationType === 'fixed' && (goalsEnvelope.fixedAmount ?? 0) > 0
      ? Number(goalsEnvelope.fixedAmount)
      : ((currentProcessedIncome?.total ?? 0) > 0
          ? (currentProcessedIncome?.total ?? 0)
          : (selectedProcessedIncome?.total ?? 0)) *
        ((goalsEnvelope?.percentage ?? 0) / 100);

  const offsetFromNow = (year - currentYear) * 12 + (month - currentMonth);
  if (offsetFromNow > 0) {
    return Math.max(
      Number(cumulativeTotal),
      Number(currentCumulativeTotal) + offsetFromNow * monthlyContribution
    );
  }
  return Number(cumulativeTotal);
}

export function useCreateGoals() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: GoalsPost) => {
      const id = payload.id ?? generateUuid();
      const fullPayload: GoalsPost = { ...payload, id };
      return runOfflineFirstMutation({
        queryClient,
        entityType: 'goals',
        entityId: id,
        action: 'CREATE',
        payload: fullPayload as Record<string, any>,
        onlineFn: () => apiService.createGoals(fullPayload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['goals'], fullPayload as any),
      });
    },
    onSuccess: (outcome) => {
      showToast(t('notifications.goals.created'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['goals'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useUpdateGoals() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (payload: Goals) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'goals',
        entityId: payload.id,
        action: 'UPDATE',
        payload: payload as Record<string, any>,
        onlineFn: () => apiService.updateGoals(payload),
        optimisticUpdate: () =>
          upsertInPaginatedQuery(queryClient, ['goals'], payload as any, false),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.goals.updated'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['goals'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}

export function useDeleteGoals() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: async (id: string) =>
      runOfflineFirstMutation({
        queryClient,
        entityType: 'goals',
        entityId: id,
        action: 'DELETE',
        payload: null,
        onlineFn: () => apiService.deleteGoals(id),
        optimisticUpdate: () => removeFromPaginatedQuery(queryClient, ['goals'], id),
      }),
    onSuccess: (outcome) => {
      showToast(t('notifications.goals.deleted'), 'success');
      if (!outcome?.offline) {
        queryClient.invalidateQueries({ queryKey: ['goals'] });
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    },
  });
}
