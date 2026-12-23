import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { CreditCardFormModal } from '../CreditCardFormModal';
import * as settingsApi from 'src/features/settings/api/useSettingsApi';
import { CreditCards } from 'src/types';

const mockCreateAsync = jest.fn();
const mockUpdateAsync = jest.fn();
const mockDeleteAsync = jest.fn();

describe('CreditCardFormModal (Organism)', () => {
  beforeEach(() => {
    mockCreateAsync.mockReset().mockResolvedValue(undefined);
    mockUpdateAsync.mockReset().mockResolvedValue(undefined);
    mockDeleteAsync.mockReset().mockResolvedValue(undefined);

    jest.spyOn(settingsApi, 'useCreateCreditCards').mockReturnValue({
      mutateAsync: mockCreateAsync,
      isPending: false,
    } as any);
    jest.spyOn(settingsApi, 'useUpdateCreditCards').mockReturnValue({
      mutateAsync: mockUpdateAsync,
      isPending: false,
    } as any);
    jest.spyOn(settingsApi, 'useDeleteCreditCards').mockReturnValue({
      mutateAsync: mockDeleteAsync,
      isPending: false,
    } as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates a credit card with a custom free color', async () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <CreditCardFormModal visible onClose={onClose} data={null} />
    );

    fireEvent.changeText(getByTestId('credit-card-name-input'), 'Nubank');
    fireEvent.changeText(
      getByTestId('credit-card-color-picker-hex-input'),
      '#8A05BE'
    );
    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockCreateAsync).toHaveBeenCalledWith({
      name: 'Nubank',
      flag: 'Visa',
      type: 'Credit',
      closingDay: null,
      dueDay: null,
      color: '#8A05BE',
    });
  });

  it('loads and updates an existing credit card color', async () => {
    const existingCard: CreditCards = {
      id: 'card-1',
      name: 'Inter',
      flag: 'Mastercard',
      type: 'Both',
      closingDay: 10,
      dueDay: 17,
      color: '#FF7A00',
      active: true,
      userId: 'user-1',
    };

    const onClose = jest.fn();
    const { getByTestId } = render(
      <CreditCardFormModal visible onClose={onClose} data={existingCard} />
    );

    expect(
      getByTestId('credit-card-color-picker-hex-input').props.value
    ).toBe('#FF7A00');

    fireEvent.changeText(
      getByTestId('credit-card-color-picker-hex-input'),
      '#00C49F'
    );
    fireEvent.press(getByTestId('modal-submit-button'));
    await Promise.resolve();

    expect(mockUpdateAsync).toHaveBeenCalledWith({
      id: 'card-1',
      name: 'Inter',
      flag: 'Mastercard',
      type: 'Both',
      closingDay: 10,
      dueDay: 17,
      color: '#00C49F',
      active: true,
      userId: 'user-1',
    });
  });
});
