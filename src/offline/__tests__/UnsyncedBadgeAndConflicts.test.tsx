import React from 'react';
import TestRenderer from 'react-test-renderer';
import { render, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UnsyncedBadge } from '../components/UnsyncedBadge';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { SyncConflictsScreen } from 'src/features/sync/screens/SyncConflictsScreen';
import * as syncService from 'src/features/sync/api/syncService';

jest.mock('src/components/Toast', () => ({
  useToast: () => ({ showToast: jest.fn() }),
}));

describe('UnsyncedBadge & SyncConflictsScreen', () => {
  beforeEach(() => {
    useOfflineSyncStore.setState({
      activeUserId: 'user-1',
      isOnline: true,
      isSyncing: false,
      syncingOpIds: [],
      outbox: [],
      openConflicts: [],
      entityStatusMap: {},
    });
    jest.restoreAllMocks();
  });

  it('renders nothing when item is synced and badge when pending', () => {
    const { queryByTestId, rerender, unmount } = render(
      <UnsyncedBadge entityId="tx-99" />
    );
    expect(queryByTestId('unsynced-badge-tx-99')).toBeNull();

    TestRenderer.act(() => {
      useOfflineSyncStore.setState({
        entityStatusMap: { 'tx-99': 'pending' },
      });
    });
    rerender(<UnsyncedBadge entityId="tx-99" />);
    expect(queryByTestId('unsynced-badge-tx-99')).toBeTruthy();
    unmount();
  });

  it('resolves a Git conflict using KEEP_LOCAL on SyncConflictsScreen', async () => {
    const resolveSpy = jest
      .spyOn(syncService, 'resolveConflict')
      .mockResolvedValue({ data: { conflict: {} as any } } as any);

    const qc = new QueryClient();
    const goBack = jest.fn();

    useOfflineSyncStore.setState({
      openConflicts: [
        {
          id: 'conflict-1',
          userId: 'user-1',
          opId: 'op-1',
          entityType: 'transactions',
          entityId: 'tx-1',
          action: 'UPDATE',
          conflictKind: 'FIELD_COLLISION',
          baseVersion: 1,
          remoteVersion: 2,
          baseSnapshot: { description: 'Mercado', amount: 100 },
          localSnapshot: { description: 'Mercado', amount: 150 },
          remoteSnapshot: { description: 'Mercado', amount: 120 },
          autoMergedSnapshot: null,
          conflictingFields: ['amount'],
          errorCode: null,
          status: 'OPEN',
          resolution: null,
          resolvedAt: null,
          createdAt: new Date().toISOString(),
        },
      ],
      entityStatusMap: { 'tx-1': 'conflict' },
    });

    const { getByTestId, unmount } = render(
      <QueryClientProvider client={qc}>
        <SyncConflictsScreen navigation={{ goBack }} />
      </QueryClientProvider>
    );

    await TestRenderer.act(async () => {
      await fireEvent.press(getByTestId('resolve-keep-local'));
    });

    expect(resolveSpy).toHaveBeenCalledWith('conflict-1', {
      resolution: 'KEEP_LOCAL',
      customPayload: undefined,
    });
    expect(useOfflineSyncStore.getState().openConflicts).toHaveLength(0);
    expect(goBack).toHaveBeenCalled();
    unmount();
  });
});
