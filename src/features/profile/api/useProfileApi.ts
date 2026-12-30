import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useToast } from 'src/components/Toast';
import * as apiService from 'src/api/services';
import { getAccessToken } from 'src/api/client';
import { useIncomeStore } from 'src/store/useIncomeStore';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { getBootstrapStorage } from 'src/offline/storage/mmkvStorage';
import { useOfflineSyncStore } from 'src/offline/store/useOfflineSyncStore';
import { isNetworkError } from 'src/offline/mutations/offlineMutations';
import {
  hydrateQueryClientFromMMKV,
  resetWindowCacheSession,
} from 'src/offline/window/WindowCacheManager';
import { User } from 'src/types';

export function useUser() {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['user'],
    queryFn: async () => {
      try {
        const res = await apiService.getUser();
        const user = res.data;
        if (user?.id) {
          getBootstrapStorage().setJSON('last_user', user);
          useOfflineSyncStore.getState().hydrateForUser(user.id);
          hydrateQueryClientFromMMKV(user.id, queryClient);
        }
        return user;
      } catch (err) {
        if (isNetworkError(err) && getAccessToken()) {
          const cached = getBootstrapStorage().getJSON<User>('last_user');
          if (cached?.id) {
            useOfflineSyncStore.getState().hydrateForUser(cached.id);
            hydrateQueryClientFromMMKV(cached.id, queryClient);
            return cached;
          }
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 30000,
  });
}

export function useUpdateUser(onSuccess?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name?: string; avatar?: string | null }) =>
      apiService.updateProfile(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      onSuccess?.();
    },
  });
}

export function useChangePassword(onSuccess?: () => void) {
  return useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      apiService.changePassword(payload),
    onSuccess: () => onSuccess?.(),
  });
}

export function useCompleteRegistration(onSuccess?: () => void) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const { showToast } = useToast();
  return useMutation({
    mutationFn: () => apiService.completeRegistration(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      onSuccess?.();
    },
    onError: () => {
      showToast(t('notifications.registration.error_complete'), 'error');
    },
  });
}

export function useDeleteAccount(onSuccess?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiService.deleteAccount(),
    onSettled: () => {
      resetWindowCacheSession();
      useOfflineSyncStore.getState().clearForLogout();
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'user',
      });
      queryClient.setQueryData(['user'], null);
      useIncomeStore.getState().setIncome(0);
      useSelectedMonthYearStore.getState().reset();
      onSuccess?.();
    },
  });
}
