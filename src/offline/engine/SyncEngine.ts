import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import * as syncService from 'src/features/sync/api/syncService';
import { navigateToConflicts } from 'src/navigation/navigationRef';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import {
  prefetchThreeMonthWindow,
  removeBaseSnapshot,
  saveBaseSnapshotForce,
  subscribeQueryClientToMMKV,
} from '../window/WindowCacheManager';

let isFlushing = false;

export async function flushOutboxNow(
  queryClient: QueryClient
): Promise<void> {
  const store = useOfflineSyncStore.getState();
  if (isFlushing || !store.activeUserId || !store.isOnline) return;
  if (store.outbox.length === 0) return;

  isFlushing = true;
  const userId = store.activeUserId;
  const batch = [...store.outbox];
  const opIds = batch.map((op) => op.opId);
  store.setSyncing(true, opIds);

  try {
    const res = await syncService.pushSyncBatch(batch);
    const results = res.data?.results ?? [];
    const openConflicts = res.data?.openConflicts ?? [];

    const appliedOpIds: string[] = [];
    for (const item of results) {
      if (item.status === 'APPLIED' || item.status === 'AUTO_MERGED') {
        appliedOpIds.push(item.opId);
        if (item.mergedSnapshot) {
          saveBaseSnapshotForce(userId, item.entityType, item.mergedSnapshot);
        } else {
          const orig = batch.find((o) => o.opId === item.opId);
          if (orig?.action === 'DELETE') {
            removeBaseSnapshot(userId, item.entityId);
          }
        }
      }
    }

    if (appliedOpIds.length > 0) {
      useOfflineSyncStore.getState().markOperationsApplied(appliedOpIds);
    }

    useOfflineSyncStore.getState().setOpenConflicts(openConflicts);

    await queryClient.invalidateQueries();
    await prefetchThreeMonthWindow(userId, queryClient);

    if (openConflicts.length > 0) {
      navigateToConflicts();
    }
  } catch {
    // Keep outbox intact on network failure; will retry on next reconnect
  } finally {
    useOfflineSyncStore.getState().setSyncing(false);
    isFlushing = false;
  }
}

export async function refreshConflictsFromServer(): Promise<void> {
  const store = useOfflineSyncStore.getState();
  if (!store.activeUserId || !store.isOnline) return;
  try {
    const res = await syncService.getOpenConflicts();
    const list = res.data?.conflicts ?? [];
    useOfflineSyncStore.getState().setOpenConflicts(list);
    if (list.length > 0) {
      navigateToConflicts();
    }
  } catch {
    // Ignore silently
  }
}

export function useOfflineSyncEngine(userId?: string): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return undefined;

    useOfflineSyncStore.getState().hydrateForUser(userId);
    subscribeQueryClientToMMKV(userId, queryClient);

    const handleConnectivity = async (connected: boolean) => {
      const prevOnline = useOfflineSyncStore.getState().isOnline;
      useOfflineSyncStore.getState().setOnline(connected);

      if (connected) {
        if (useOfflineSyncStore.getState().outbox.length > 0) {
          await flushOutboxNow(queryClient);
        } else if (!prevOnline) {
          await refreshConflictsFromServer();
          await prefetchThreeMonthWindow(userId, queryClient);
        }
      }
    };

    // Initial check
    NetInfo.fetch()
      .then((state) => {
        const connected =
          state.isConnected !== false && state.isInternetReachable !== false;
        useOfflineSyncStore.getState().setOnline(connected);
        if (connected) {
          if (useOfflineSyncStore.getState().outbox.length > 0) {
            flushOutboxNow(queryClient);
          } else {
            refreshConflictsFromServer();
            prefetchThreeMonthWindow(userId, queryClient);
          }
        }
      })
      .catch(() => {
        // Default keep online status
      });

    const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      const connected =
        state.isConnected !== false && state.isInternetReachable !== false;
      handleConnectivity(connected);
    });

    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        NetInfo.fetch()
          .then((state) => {
            const connected =
              state.isConnected !== false &&
              state.isInternetReachable !== false;
            handleConnectivity(connected);
          })
          .catch(() => {});
      }
    };

    const appStateSub = AppState.addEventListener('change', handleAppState);

    return () => {
      unsubscribeNetInfo();
      appStateSub.remove();
    };
  }, [userId, queryClient]);
}
