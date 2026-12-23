import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { EnvelopeLimitFormModal } from '../EnvelopeLimitFormModal';
import * as envelopesApi from 'src/features/envelopes/api/useEnvelopesApi';
import { useIncomeStore } from 'src/store/useIncomeStore';
import { Envelopes } from 'src/types';

const mockMutateAsync = jest.fn();
const mockCreateAsync = jest.fn();
const mockDeleteAsync = jest.fn();

describe('EnvelopeLimitFormModal (Organism)', () => {
  beforeEach(() => {
    mockMutateAsync.mockReset();
    mockMutateAsync.mockResolvedValue(undefined);
    mockCreateAsync.mockReset();
    mockCreateAsync.mockResolvedValue(undefined);
    mockDeleteAsync.mockReset();
    mockDeleteAsync.mockResolvedValue(undefined);
    jest.spyOn(envelopesApi, 'useCreateEnvelopes').mockReturnValue({
      mutateAsync: mockCreateAsync,
      isPending: false,
    } as any);
    jest.spyOn(envelopesApi, 'useUpdateEnvelopes').mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as any);
    jest.spyOn(envelopesApi, 'useDeleteEnvelopes').mockReturnValue({
      mutateAsync: mockDeleteAsync,
      isPending: false,
    } as any);
    useIncomeStore.setState({ income: 3842.5 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const envelope: Envelopes = {
    id: 'env-1',
    name: 'leisure',
    color: '#1877F2',
    percentage: 10,
  };

  const allEnvelopes: Envelopes[] = [
    envelope,
    { id: 'env-2', name: 'fixed', color: '#22C55E', percentage: 50 },
  ];

  it('preserves full percentage precision when typing a currency limit so R$200 saves as R$200.00', async () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <EnvelopeLimitFormModal
        visible
        onClose={onClose}
        data={envelope}
        allEnvelopes={allEnvelopes}
      />
    );

    const input = getByTestId('envelope-value-input');
    fireEvent.changeText(input, '20000');

    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockMutateAsync).toHaveBeenCalledTimes(1);
    const payload = mockMutateAsync.mock.calls[0][0];
    const savedAmount = (payload.percentage / 100) * 3842.5;
    expect(savedAmount).toBeCloseTo(200, 10);
  });

  it('resets percentage to 0 when the currency input is cleared', async () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <EnvelopeLimitFormModal
        visible
        onClose={onClose}
        data={envelope}
        allEnvelopes={allEnvelopes}
      />
    );

    const input = getByTestId('envelope-value-input');
    fireEvent.changeText(input, '');

    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockMutateAsync).toHaveBeenCalledWith({
      id: 'env-1',
      name: 'leisure',
      color: '#1877F2',
      percentage: 0,
      allocationType: 'percentage',
      fixedAmount: null,
    });
  });

  it('creates a custom envelope when data is null', async () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <EnvelopeLimitFormModal
        visible
        onClose={onClose}
        data={null}
        allEnvelopes={allEnvelopes}
      />
    );

    fireEvent.changeText(getByTestId('envelope-name-input'), 'Viagem');
    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockCreateAsync).toHaveBeenCalledWith({
      name: 'Viagem',
      color: '#1877F2',
      percentage: 0,
      allocationType: 'percentage',
      fixedAmount: null,
      order: 3,
    });
  });

  it('allows selecting any custom free color for an envelope', async () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <EnvelopeLimitFormModal
        visible
        onClose={onClose}
        data={envelope}
        allEnvelopes={allEnvelopes}
      />
    );

    fireEvent.changeText(
      getByTestId('envelope-color-picker-hex-input'),
      '#8A05BE'
    );
    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockMutateAsync).toHaveBeenCalledWith({
      id: 'env-1',
      name: 'leisure',
      color: '#8A05BE',
      percentage: 10,
      allocationType: 'percentage',
      fixedAmount: null,
    });
  });

  it('allows configuring a fixed monthly amount for an envelope', async () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <EnvelopeLimitFormModal
        visible
        onClose={onClose}
        data={envelope}
        allEnvelopes={allEnvelopes}
      />
    );

    fireEvent.press(getByTestId('envelope-mode-fixed'));
    fireEvent.changeText(getByTestId('envelope-fixed-amount-input'), '20000');
    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockMutateAsync).toHaveBeenCalledWith({
      id: 'env-1',
      name: 'leisure',
      color: '#1877F2',
      percentage: 0,
      allocationType: 'fixed',
      fixedAmount: 200,
    });
  });

  it('shows delete button for custom envelopes and hides it for debts and goals', () => {
    const { queryByTestId, rerender } = render(
      <EnvelopeLimitFormModal
        visible
        onClose={jest.fn()}
        data={envelope}
        allEnvelopes={allEnvelopes}
      />
    );
    expect(queryByTestId('modal-delete-button')).toBeTruthy();

    rerender(
      <EnvelopeLimitFormModal
        visible
        onClose={jest.fn()}
        data={{ ...envelope, name: 'debts' }}
        allEnvelopes={allEnvelopes}
      />
    );
    expect(queryByTestId('modal-delete-button')).toBeNull();

    rerender(
      <EnvelopeLimitFormModal
        visible
        onClose={jest.fn()}
        data={{ ...envelope, name: 'goals' }}
        allEnvelopes={allEnvelopes}
      />
    );
    expect(queryByTestId('modal-delete-button')).toBeNull();
  });
});
