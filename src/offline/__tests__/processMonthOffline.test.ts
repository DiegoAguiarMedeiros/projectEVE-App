import React from 'react';
import TestRenderer, { ReactTestRenderer } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { useIncomeStore } from 'src/store/useIncomeStore';
import {
  applyProcessedIncomeOptimistic,
  insertTransactionOptimistic,
} from '../mutations/offlineMutations';
import { useProcessAllIncomes } from 'src/features/incomes/api/useIncomesApi';

jest.mock('src/components/Toast', () => ({
  useToast: () => ({ showToast: jest.fn() }),
}));

describe('Offline month processing (e.g. March)', () => {
  beforeEach(() => {
    useOfflineSyncStore.setState({
      activeUserId: 'user-1',
      isOnline: false,
      isSyncing: false,
      syncingOpIds: [],
      outbox: [],
      openConflicts: [],
      entityStatusMap: {},
    });
    useSelectedMonthYearStore.setState({
      year: 2027,
      month: 3,
      hasMonthProcessed: false,
    });
    useIncomeStore.setState({ income: 3000 });
  });

  it('queues processed-incomes CREATE ops, unlocks March, allocates envelopes, and supports offline transactions', async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });

    qc.setQueryData(['envelopes'], [
      { id: 'env-housing', name: 'housing', color: '#7C3AED', percentage: 0, allocationType: 'fixed', fixedAmount: 1000 },
      { id: 'env-food', name: 'food', color: '#22C55E', percentage: 50, allocationType: 'percentage', fixedAmount: null },
      { id: 'env-goals', name: 'goals', color: '#0EA5E9', percentage: 20, allocationType: 'percentage', fixedAmount: null },
    ]);
    qc.setQueryData(['incomes'], {
      data: [
        { id: 'inc-1', description: 'Salário Principal', amount: 2000, paymentDay: 5 },
        { id: 'inc-2', description: 'Freela', amount: 1000, paymentDay: 15 },
      ],
      totalItems: 2,
    });
    qc.setQueryData(['processed-incomes', 'months'], { 2027: [1, 2] });

    let capturedMutation: ReturnType<typeof useProcessAllIncomes> | null = null;
    const Harness = () => {
      capturedMutation = useProcessAllIncomes();
      return null;
    };

    let renderer: ReactTestRenderer;
    TestRenderer.act(() => {
      renderer = TestRenderer.create(
        React.createElement(QueryClientProvider, { client: qc }, React.createElement(Harness))
      );
    });

    await TestRenderer.act(async () => {
      await capturedMutation!.mutateAsync({ year: 2027, month: 3 });
    });

    const outbox = useOfflineSyncStore.getState().outbox;
    expect(outbox).toHaveLength(2);
    expect(outbox[0]).toMatchObject({
      entityType: 'processed-incomes',
      action: 'CREATE',
      monthKey: '2027-03',
      payload: {
        description: 'Salário Principal',
        year: 2027,
        month: 3,
        day: 5,
        totalIncomeProcessed: 2000,
        isSplitted: true,
      },
    });
    expect(outbox[1]).toMatchObject({
      entityType: 'processed-incomes',
      action: 'CREATE',
      monthKey: '2027-03',
      payload: {
        description: 'Freela',
        year: 2027,
        month: 3,
        day: 15,
        totalIncomeProcessed: 1000,
        isSplitted: true,
      },
    });

    // Unlocks March 2027
    expect(qc.getQueryData(['processed-incomes', 'months'])).toEqual({ 2027: [1, 2, 3] });
    expect(useSelectedMonthYearStore.getState().hasMonthProcessed).toBe(true);
    expect(qc.getQueryData(['processed-incomes-total', 2027, 3])).toEqual({ total: 3000 });

    // Allocates fixed (housing: 1000) + remaining 2000 split (food: 50% = 1000, goals: 20% + 30% unallocated = 1000)
    const monthlyEnvs = qc.getQueryData<any[]>(['envelopes', 'with-amount', 2027, 3]);
    expect(monthlyEnvs?.find((e) => e.id === 'env-housing')?.amount).toBe(1000);
    expect(monthlyEnvs?.find((e) => e.id === 'env-food')?.amount).toBe(1000);
    expect(monthlyEnvs?.find((e) => e.id === 'env-goals')?.amount).toBe(1000);

    // Dashboard overview & donut chart populated
    const overview = qc.getQueryData<any[]>(['graph-analytics-envelopes-month-overview', 2027, 3]);
    expect(overview?.find((c) => c.title === 'incomes')?.total).toBe(3000);
    expect(overview?.find((c) => c.title === 'goals')?.total).toBe(1000);
    expect(overview?.find((c) => c.title === 'balance')?.total).toBe(2000);

    // Transaction list initialized & offline debit updates balance
    expect(qc.getQueryData(['transactions', 'env-food', 2027, 3])).toEqual({
      data: [],
      totalItems: 0,
      totalPages: 0,
      currentPage: 0,
    });

    insertTransactionOptimistic(qc, {
      id: 'tx-offline-1',
      envelopeId: 'env-food',
      description: 'Mercado',
      amount: 150,
      date: '2027-03-10',
      referenceYear: 2027,
      referenceMonth: 3,
      type: 'Debit',
      status: 'transaction.status.completed',
    });

    const updatedFood = qc
      .getQueryData<any[]>(['envelopes', 'with-amount', 2027, 3])
      ?.find((e) => e.id === 'env-food');
    expect(updatedFood?.amount).toBe(850);

    TestRenderer.act(() => renderer!.unmount());
  });

  it('credits only the target envelope for single-envelope (isSplitted: false) offline income', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });

    qc.setQueryData(['envelopes'], [
      { id: 'env-housing', name: 'housing', color: '#7C3AED', percentage: 50, allocationType: 'percentage' },
      { id: 'env-food', name: 'food', color: '#22C55E', percentage: 50, allocationType: 'percentage' },
    ]);

    applyProcessedIncomeOptimistic(qc, [
      {
        id: 'pi-single',
        year: 2027,
        month: 3,
        totalIncomeProcessed: 500,
        isSplitted: false,
        envelopeId: 'env-housing',
      },
    ]);

    const monthlyEnvs = qc.getQueryData<any[]>(['envelopes', 'with-amount', 2027, 3]);
    expect(monthlyEnvs?.find((e) => e.id === 'env-housing')?.amount).toBe(500);
    expect(monthlyEnvs?.find((e) => e.id === 'env-food')?.amount).toBe(0);
    expect(qc.getQueryData(['processed-incomes', 'months'])).toEqual({ 2027: [3] });
    expect(useSelectedMonthYearStore.getState().hasMonthProcessed).toBe(true);
  });
});
