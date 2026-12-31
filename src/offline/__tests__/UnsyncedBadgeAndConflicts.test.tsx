import React from 'react';
import TestRenderer from 'react-test-renderer';
import { render, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UnsyncedBadge } from '../components/UnsyncedBadge';
import { OfflineSyncBanner } from '../components/OfflineSyncBanner';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { SyncConflictsScreen } from 'src/features/sync/screens/SyncConflictsScreen';
import {
  extractBudgetReallocationContext,
  extractRecordSummaryChips,
  formatConflictFieldValue,
} from 'src/features/sync/utils/conflictFormatters';
import * as syncService from 'src/features/sync/api/syncService';
import * as apiService from 'src/api/services';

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

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    qc.setQueryData(['envelopes'], [
      { id: 'env-1', name: 'Mercado', color: '#22C55E', percentage: 20 },
    ]);
    qc.setQueryData(['credit-cards'], {
      data: [{ id: 'card-1', name: 'Nubank', flag: 'Mastercard' }],
    });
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

  it('formats conflict field values and record summary chips cleanly', () => {
    const dict: Record<string, string> = {
      'transaction.status.completed': 'Pago',
      'transaction.status.pending': 'Pendente',
      'envelope.transaction.payment_method.CreditCard': 'Cartão de Crédito',
      'envelope.transaction.payment_method.Pix': 'Pix',
      housing: 'Habitação',
      'sync.values.yes': 'Sim',
      'sync.values.no': 'Não',
      'sync.values.none': 'Nenhum',
      'sync.values.type_debit': 'Saída',
      'sync.values.type_credit': 'Entrada',
    };
    const mockT = ((key: string, fallback?: string) =>
      dict[key] ?? (typeof fallback === 'string' ? fallback : key)) as any;

    const ctx = {
      t: mockT,
      envelopesMap: {
        'env-1': { id: 'env-1', name: 'Mercado', color: '#22C55E' },
        'env-2': { id: 'env-2', name: 'housing', color: '#7C3AED' },
      },
      cardsMap: {
        'card-1': { id: 'card-1', name: 'Nubank', flag: 'Mastercard' },
      },
    };

    const statusRes = formatConflictFieldValue(
      'status',
      'transaction.status.completed',
      ctx
    );
    expect(statusRes).toEqual({ text: 'Pago', tone: 'success' });

    const amountRes = formatConflictFieldValue('amount', 150, ctx);
    expect(amountRes.text).toContain('150');

    const envRes = formatConflictFieldValue('envelopeId', 'env-1', ctx);
    expect(envRes).toEqual({ text: 'Mercado', colorDot: '#22C55E' });

    const defaultEnvRes = formatConflictFieldValue('envelopeId', 'env-2', ctx);
    expect(defaultEnvRes).toEqual({ text: 'Habitação', colorDot: '#7C3AED' });

    const fullPaymentRes = formatConflictFieldValue(
      'paymentMethod',
      'envelope.transaction.payment_method.Pix',
      ctx
    );
    expect(fullPaymentRes).toEqual({ text: 'Pix' });

    const debitTypeRes = formatConflictFieldValue('type', 'Debit', ctx);
    expect(debitTypeRes).toEqual({ text: 'Saída', tone: 'error' });

    const creditTypeRes = formatConflictFieldValue('type', 'Credit', ctx);
    expect(creditTypeRes).toEqual({ text: 'Entrada', tone: 'success' });

    const cardRes = formatConflictFieldValue('creditCardId', 'card-1', ctx);
    expect(cardRes).toEqual({ text: 'Nubank (Mastercard)' });

    const chips = extractRecordSummaryChips(
      {
        id: 'c-1',
        userId: 'u-1',
        opId: 'op-1',
        entityType: 'transactions',
        entityId: 'tx-1',
        action: 'PATCH_STATUS',
        conflictKind: 'MODIFY_DELETE',
        baseVersion: 1,
        remoteVersion: 2,
        baseSnapshot: {
          description: 'Compra',
          amount: 150,
          status: 'transaction.status.pending',
          envelopeId: 'env-1',
          paymentMethod: 'CreditCard',
          creditCardId: 'card-1',
        },
        localSnapshot: {
          description: 'Compra',
          amount: 150,
          status: 'transaction.status.completed',
          envelopeId: 'env-1',
          paymentMethod: 'CreditCard',
          creditCardId: 'card-1',
        },
        remoteSnapshot: null,
        autoMergedSnapshot: null,
        conflictingFields: ['status'],
        errorCode: null,
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      },
      ctx
    );

    expect(chips.some((c) => c.key === 'envelopeId' && c.label === 'Mercado')).toBe(
      true
    );
    expect(chips.some((c) => c.key === 'paymentMethod' && c.label === 'Cartão de Crédito')).toBe(
      true
    );
    // Status chip is omitted from summary when already shown in the diff list
    expect(chips.some((c) => c.key === 'status')).toBe(false);

    const debitChips = extractRecordSummaryChips(
      {
        id: 'c-2',
        userId: 'u-1',
        opId: 'op-2',
        entityType: 'transactions',
        entityId: 'tx-2',
        action: 'PATCH_STATUS',
        conflictKind: 'MODIFY_DELETE',
        baseVersion: 1,
        remoteVersion: 2,
        baseSnapshot: {
          description: 'teste',
          amount: 100,
          type: 'Debit',
          envelopeId: 'env-2',
          paymentMethod: 'envelope.transaction.payment_method.Pix',
        },
        localSnapshot: {
          description: 'teste',
          amount: 100,
          type: 'Debit',
          envelopeId: 'env-2',
          paymentMethod: 'envelope.transaction.payment_method.Pix',
        },
        remoteSnapshot: null,
        autoMergedSnapshot: null,
        conflictingFields: ['status'],
        errorCode: null,
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      },
      ctx
    );

    expect(debitChips.find((c) => c.key === 'envelopeId')?.label).toBe('Habitação');
    expect(debitChips.find((c) => c.key === 'paymentMethod')).toMatchObject({
      label: 'Pix',
      paymentMethodKey: 'envelope.transaction.payment_method.Pix',
    });
    expect(debitChips.find((c) => c.key === 'type')).toMatchObject({
      label: 'Saída',
      tone: 'error',
      icon: 'type_debit',
    });

    const creditChips = extractRecordSummaryChips(
      {
        id: 'c-3',
        userId: 'u-1',
        opId: 'op-3',
        entityType: 'transactions',
        entityId: 'tx-3',
        action: 'PATCH_STATUS',
        conflictKind: 'MODIFY_DELETE',
        baseVersion: 1,
        remoteVersion: 2,
        baseSnapshot: { description: 'salário', amount: 500, type: 'Credit' },
        localSnapshot: { description: 'salário', amount: 500, type: 'Credit' },
        remoteSnapshot: null,
        autoMergedSnapshot: null,
        conflictingFields: ['status'],
        errorCode: null,
        status: 'OPEN',
        resolution: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      },
      ctx
    );

    expect(creditChips.find((c) => c.key === 'type')).toMatchObject({
      label: 'Entrada',
      tone: 'success',
      icon: 'type_credit',
    });
  });

  it('renders tailored MODIFY_DELETE UI without raw markers or merge button', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    qc.setQueryData(['envelopes'], [
      { id: 'env-1', name: 'Mercado', color: '#22C55E', percentage: 20 },
    ]);
    qc.setQueryData(['credit-cards'], { data: [] });

    useOfflineSyncStore.setState({
      openConflicts: [
        {
          id: 'conflict-md',
          userId: 'user-1',
          opId: 'op-md',
          entityType: 'transactions',
          entityId: 'tx-md',
          action: 'PATCH_STATUS',
          conflictKind: 'MODIFY_DELETE',
          baseVersion: 1,
          remoteVersion: 2,
          baseSnapshot: {
            description: 'Internet',
            amount: 120,
            status: 'transaction.status.pending',
            envelopeId: 'env-1',
          },
          localSnapshot: {
            description: 'Internet',
            amount: 120,
            status: 'transaction.status.completed',
            envelopeId: 'env-1',
          },
          remoteSnapshot: null,
          autoMergedSnapshot: null,
          conflictingFields: ['status'],
          errorCode: null,
          status: 'OPEN',
          resolution: null,
          resolvedAt: null,
          createdAt: new Date().toISOString(),
        },
      ],
      entityStatusMap: { 'tx-md': 'conflict' },
    });

    const { getByText, queryByTestId, queryByText, unmount } = render(
      <QueryClientProvider client={qc}>
        <SyncConflictsScreen navigation={{ goBack: jest.fn() }} />
      </QueryClientProvider>
    );

    expect(getByText('sync.badges.modified_on_app')).toBeTruthy();
    expect(getByText('sync.badges.deleted_on_server')).toBeTruthy();
    expect(getByText('sync.buttons.keep_deletion')).toBeTruthy();
    expect(getByText('sync.buttons.restore_app_version')).toBeTruthy();
    expect(queryByTestId('resolve-custom-merge')).toBeNull();
    expect(getByText('sync.actions.PATCH_STATUS')).toBeTruthy();
    expect(getByText('sync.actions.PATCH_STATUS').props.children).not.toBe(
      'PATCH_STATUS'
    );
    expect(queryByText('<<<<<<<')).toBeNull();
    expect(queryByText('>>>>>>>')).toBeNull();
    TestRenderer.act(() => unmount());
  });

  it('extracts budget reallocation context for exceeds_budget DOMAIN_RULE conflicts', () => {
    const baseConflict: any = {
      id: 'c-br',
      userId: 'u-1',
      opId: 'op-br',
      entityType: 'transactions',
      entityId: 'tx-br',
      action: 'PATCH_STATUS',
      conflictKind: 'DOMAIN_RULE',
      baseVersion: 1,
      remoteVersion: 1,
      baseSnapshot: {
        description: 'teste',
        amount: 100,
        status: 'transaction.status.overdue',
        envelopeId: 'env-housing',
        date: '2026-12-30',
        referenceYear: 2026,
        referenceMonth: 12,
      },
      localSnapshot: {
        description: 'teste',
        amount: 100,
        status: 'transaction.status.completed',
        envelopeId: 'env-housing',
        date: '2026-12-30',
        referenceYear: 2026,
        referenceMonth: 12,
      },
      remoteSnapshot: null,
      autoMergedSnapshot: null,
      conflictingFields: ['status'],
      errorCode: 'errors.transactions.exceeds_budget',
      status: 'OPEN',
      resolution: null,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    };

    expect(extractBudgetReallocationContext(baseConflict)).toEqual({
      targetEnvelopeId: 'env-housing',
      year: 2026,
      month: 12,
      requiredDelta: 100,
    });

    const updateConflict: any = {
      ...baseConflict,
      action: 'UPDATE',
      remoteSnapshot: {
        ...baseConflict.baseSnapshot,
        amount: 60,
        status: 'transaction.status.completed',
      },
      localSnapshot: {
        ...baseConflict.localSnapshot,
        amount: 100,
        status: 'transaction.status.completed',
      },
    };

    expect(extractBudgetReallocationContext(updateConflict)).toEqual({
      targetEnvelopeId: 'env-housing',
      year: 2026,
      month: 12,
      requiredDelta: 40,
    });

    expect(
      extractBudgetReallocationContext({
        ...baseConflict,
        conflictKind: 'FIELD_COLLISION',
      })
    ).toBeNull();

    expect(
      extractBudgetReallocationContext({
        ...baseConflict,
        errorCode: 'errors.other',
      })
    ).toBeNull();

    const mergedConflict: any = {
      ...baseConflict,
      remoteSnapshot: {
        ...baseConflict.baseSnapshot,
        amount: 800,
        status: 'transaction.status.pending',
      },
      localSnapshot: {
        ...baseConflict.baseSnapshot,
        amount: 100,
        status: 'transaction.status.completed',
      },
      autoMergedSnapshot: {
        ...baseConflict.baseSnapshot,
        amount: 800,
        status: 'transaction.status.completed',
      },
    };

    expect(extractBudgetReallocationContext(mergedConflict)).toEqual({
      targetEnvelopeId: 'env-housing',
      year: 2026,
      month: 12,
      requiredDelta: 800,
    });

    const mergedChips = extractRecordSummaryChips(mergedConflict, {
      t: ((k: string, fb?: string) => (typeof fb === 'string' ? fb : k)) as any,
      envelopesMap: {
        'env-housing': { id: 'env-housing', name: 'housing', color: '#7C3AED' },
      },
      cardsMap: {},
    });
    expect(mergedChips.find((c) => c.key === 'amount')?.label).toContain('800');
  });

  it('reallocates balance and resolves exceeds_budget conflict in one flow', async () => {
    const transferSpy = jest
      .spyOn(apiService, 'transferEnvelopeBalance')
      .mockResolvedValue({} as any);
    const resolveSpy = jest
      .spyOn(syncService, 'resolveConflict')
      .mockResolvedValue({ data: { conflict: {} as any } } as any);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    qc.setQueryData(['envelopes'], [
      { id: 'env-housing', name: 'housing', color: '#7C3AED', percentage: 30 },
      { id: 'env-food', name: 'food', color: '#22C55E', percentage: 20 },
    ]);
    qc.setQueryData(['envelopes', 'with-amount', 2026, 12], [
      { id: 'env-housing', name: 'housing', color: '#7C3AED', amount: 20 },
      { id: 'env-food', name: 'food', color: '#22C55E', amount: 300 },
    ]);
    qc.setQueryData(['credit-cards'], { data: [] });

    useOfflineSyncStore.setState({
      openConflicts: [
        {
          id: 'conflict-br',
          userId: 'user-1',
          opId: 'op-br',
          entityType: 'transactions',
          entityId: 'tx-br',
          action: 'PATCH_STATUS',
          conflictKind: 'DOMAIN_RULE',
          baseVersion: 1,
          remoteVersion: 1,
          baseSnapshot: {
            description: 'teste',
            amount: 100,
            status: 'transaction.status.overdue',
            envelopeId: 'env-housing',
            date: '2026-12-30',
            referenceYear: 2026,
            referenceMonth: 12,
          },
          localSnapshot: {
            description: 'teste',
            amount: 100,
            status: 'transaction.status.completed',
            envelopeId: 'env-housing',
            date: '2026-12-30',
            referenceYear: 2026,
            referenceMonth: 12,
          },
          remoteSnapshot: null,
          autoMergedSnapshot: null,
          conflictingFields: ['status'],
          errorCode: 'errors.transactions.exceeds_budget',
          status: 'OPEN',
          resolution: null,
          resolvedAt: null,
          createdAt: new Date().toISOString(),
        },
      ],
      entityStatusMap: { 'tx-br': 'conflict' },
    });

    const { getByTestId, unmount } = render(
      <QueryClientProvider client={qc}>
        <SyncConflictsScreen navigation={{ goBack: jest.fn() }} />
      </QueryClientProvider>
    );

    expect(getByTestId('budget-reallocation-card')).toBeTruthy();

    await TestRenderer.act(async () => {
      await fireEvent.press(getByTestId('reallocate-and-apply'));
    });

    expect(transferSpy).toHaveBeenCalledWith({
      fromEnvelopeId: 'env-food',
      toEnvelopeId: 'env-housing',
      amount: 80,
      year: 2026,
      month: 12,
    });
    expect(resolveSpy).toHaveBeenCalledWith('conflict-br', {
      resolution: 'CUSTOM_MERGE',
      customPayload: { status: 'transaction.status.completed' },
    });
    expect(useOfflineSyncStore.getState().openConflicts).toHaveLength(0);
    TestRenderer.act(() => unmount());
  });
});
