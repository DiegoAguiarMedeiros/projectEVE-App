import React from 'react';
import TestRenderer from 'react-test-renderer';
import { render, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UnsyncedBadge } from '../components/UnsyncedBadge';
import { OfflineSyncBanner } from '../components/OfflineSyncBanner';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { SyncConflictsScreen } from 'src/features/sync/screens/SyncConflictsScreen';
import * as syncService from 'src/features/sync/api/syncService';

jest.mock('src/components/Toast', () => ({
  useToast: () => ({ showToast: jest.fn() }),
}));

describe('UnsyncedBadge, OfflineSyncBanner & SyncConflictsScreen', () => {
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
    TestRenderer.act(() => unmount());
  });

  it('renders OfflineSyncBanner with high-contrast colors in light mode', () => {
    useOfflineSyncStore.setState({ isOnline: false });
    const { getByTestId, getByText, unmount } = render(<OfflineSyncBanner />);
    const banner = getByTestId('offline-sync-banner');
    const flatBg = Array.isArray(banner.props.style)
      ? Object.assign({}, ...banner.props.style.filter(Boolean)).backgroundColor
      : banner.props.style.backgroundColor;
    const text = getByText('sync.banner.offline');
    const flatColor = Array.isArray(text.props.style)
      ? Object.assign({}, ...text.props.style.filter(Boolean)).color
      : text.props.style.color;

    expect(flatBg).toBe('#FFF5CC');
    expect(flatColor).toBe('#7A4100');
    expect(flatBg).not.toBe(flatColor);
    TestRenderer.act(() => unmount());
  });

  it('renders OfflineSyncBanner with high-contrast dark colors in dark mode', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const themeMod = require('src/theme');
      const lightColors = themeMod.useAppTheme().colors;
      jest.spyOn(themeMod, 'useAppTheme').mockReturnValue({
        mode: 'dark',
        isDark: true,
        toggleTheme: jest.fn(),
        setThemeMode: jest.fn(),
        colors: {
          ...lightColors,
          background: {
            default: '#0D1015',
            paper: '#141A21',
            neutral: '#1C252E',
          },
          text: {
            primary: '#F4F6F8',
            secondary: '#C4CDD5',
            disabled: '#637381',
          },
        },
      });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { useOfflineSyncStore: isolatedStore } = require('../store/useOfflineSyncStore');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { OfflineSyncBanner: DarkBanner } = require('../components/OfflineSyncBanner');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { render: isolatedRender } = require('@testing-library/react-native');

      isolatedStore.setState({ isOnline: false });
      const { getByTestId, getByText, unmount } = isolatedRender(
        React.createElement(DarkBanner)
      );
      const banner = getByTestId('offline-sync-banner');
      const flatBg = Array.isArray(banner.props.style)
        ? Object.assign({}, ...banner.props.style.filter(Boolean)).backgroundColor
        : banner.props.style.backgroundColor;
      const text = getByText('sync.banner.offline');
      const flatColor = Array.isArray(text.props.style)
        ? Object.assign({}, ...text.props.style.filter(Boolean)).color
        : text.props.style.color;

      expect(flatBg).toBe('#1C252E');
      expect(flatColor).toBe('#FFD666');
      expect(flatBg).not.toBe(flatColor);
      TestRenderer.act(() => unmount());
    });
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
    TestRenderer.act(() => unmount());
  });
});
