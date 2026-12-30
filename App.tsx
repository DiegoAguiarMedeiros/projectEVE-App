import React, { useEffect, useState } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import 'src/locales/i18n';
import { loadSavedLanguage } from 'src/locales/i18n';
import { ThemeProvider, useAppTheme } from 'src/theme';
import { ToastProvider } from 'src/components/Toast';
import { RootNavigator } from 'src/navigation/RootNavigator';
import { initAuthTokens, getAccessToken, setOnUnauthorizedCallback } from 'src/api/client';
import { usePreferencesStore } from 'src/store/usePreferencesStore';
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      staleTime: 5 * 60 * 1000,
      gcTime: Infinity,
      refetchOnMount: () => useOfflineSyncStore.getState().isOnline,
      refetchOnWindowFocus: () => useOfflineSyncStore.getState().isOnline,
      retry: (failureCount, err) =>
        !useOfflineSyncStore.getState().isOnline || isNetworkError(err)
          ? false
          : failureCount < 1,
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});

setOnUnauthorizedCallback(() => {
  resetWindowCacheSession();
  useOfflineSyncStore.getState().clearForLogout();
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== 'user',
  });
  queryClient.setQueryData(['user'], null);
  useIncomeStore.getState().setIncome(0);
  useSelectedMonthYearStore.getState().reset();
});

const AppShell: React.FC = () => {
  const { isDark, colors } = useAppTheme();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.background.paper }}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <RootNavigator />
    </SafeAreaView>
  );
};

export default function App() {
  const [ready, setReady] = useState(false);
  const hydratePrefs = usePreferencesStore((s) => s.hydrate);

  useEffect(() => {
    Promise.all([initAuthTokens(), loadSavedLanguage(), hydratePrefs()])
      .then(() => {
        if (getAccessToken()) {
          const cachedUser = getBootstrapStorage().getJSON<User>('last_user');
          if (cachedUser?.id) {
            queryClient.setQueryData(['user'], cachedUser);
            useOfflineSyncStore.getState().hydrateForUser(cachedUser.id);
            hydrateQueryClientFromMMKV(cachedUser.id, queryClient);
          }
        }
      })
      .finally(() => setReady(true));
  }, [hydratePrefs]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AppShell />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
