import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppTheme } from 'src/theme';
import {
  BaseFormModal,
  CurrencyInput,
  DatePickerField,
  FormInput,
} from 'src/shared/ui';
import {
  useCreateDebts,
  useDeleteDebts,
  useUpdateDebts,
} from 'src/features/debts/api/useDebtsApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import {
  allDebtTypes,
  Debts,
  DebtType,
  Envelopes,
  filterCardsByPaymentMethod,
} from 'src/types';

export interface DebtFormModalProps {
  visible: boolean;
  onClose: () => void;
  data?: Debts | null;
  envelopes: Envelopes[];
}

function parseDateValue(value?: string | null): Date {
  if (!value) return new Date();
  const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = dayjs(value);
  return d.isValid() ? new Date(d.year(), d.month(), d.date()) : new Date();
}

export const DebtFormModal: React.FC<DebtFormModalProps> = ({
  visible,
  onClose,
  data,
  envelopes,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const createMutation = useCreateDebts();
  const updateMutation = useUpdateDebts();
  const deleteMutation = useDeleteDebts();
  const { data: creditCardsData } = useListCreditCards();

  const creditCapableCards = useMemo(
    () =>
      filterCardsByPaymentMethod(
        creditCardsData?.data ?? [],
        'envelope.transaction.payment_method.CreditCard'
      ),
    [creditCardsData?.data]
  );
  const hasCreditCard = creditCapableCards.length > 0;

  const debtsEnvelopeId = envelopes.find((e) => e.name === 'debts')?.id;

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [installmentsPaid, setInstallmentsPaid] = useState('');
  const [installmentsTotal, setInstallmentsTotal] = useState('');
  const [paymentDay, setPaymentDay] = useState('');
  const [debtType, setDebtType] = useState<DebtType>('Loan');
  const [creditCardId, setCreditCardId] = useState('');
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [errDesc, setErrDesc] = useState<string | null>(null);
  const [errAmount, setErrAmount] = useState<string | null>(null);
  const [errPaid, setErrPaid] = useState<string | null>(null);
  const [errTotal, setErrTotal] = useState<string | null>(null);
  const [errDay, setErrDay] = useState<string | null>(null);
  const [errCard, setErrCard] = useState<string | null>(null);

  const selectableDebtTypes = useMemo(
    () => allDebtTypes.filter((dt) => dt !== 'CreditCard' || hasCreditCard),
    [hasCreditCard]
  );

  useEffect(() => {
    if (visible) {
      setDescription(data?.description ?? '');
      setAmount(data?.amount ? String(data.amount) : '');
      setInstallmentsPaid(
        data?.installmentsPaid !== undefined
          ? String(data.installmentsPaid)
          : '0'
      );
      setInstallmentsTotal(
        data?.installmentsTotal !== undefined
          ? String(data.installmentsTotal)
          : ''
      );
      setPaymentDay(data?.paymentDay ? String(data.paymentDay) : '');
      setDebtType(data?.debtType ?? 'Loan');
      setCreditCardId(data?.creditCardId ?? '');
      setStartDate(parseDateValue(data?.startDate));
      setErrDesc(null);
      setErrAmount(null);
      setErrPaid(null);
      setErrTotal(null);
      setErrDay(null);
      setErrCard(null);
    }
  }, [visible, data]);

  const isEditing = Boolean(data);

  const handleSelectDebtType = (nextType: DebtType) => {
    setDebtType(nextType);
    setErrCard(null);
    if (nextType !== 'CreditCard') {
      setCreditCardId('');
    } else if (!creditCardId && creditCapableCards.length > 0) {
      const first = creditCapableCards[0];
      setCreditCardId(first.id);
      if (isEditing && first.dueDay) setPaymentDay(String(first.dueDay));
    }
  };

  const handleSelectCreditCard = (cardId: string) => {
    setCreditCardId(cardId);
    setErrCard(null);
    const card = creditCapableCards.find((c) => c.id === cardId);
    if (isEditing && card?.dueDay) {
      setPaymentDay(String(card.dueDay));
      setErrDay(null);
    }
  };

  const handleSubmit = async () => {
    if (!description.trim()) {
      setErrDesc(t('settings.debt.validation.description_required'));
      return;
    }
    setErrDesc(null);

    if (debtType === 'CreditCard' && !creditCardId) {
      setErrCard(t('settings.debt.validation.credit_card_required'));
      return;
    }
    setErrCard(null);

    if (!amount.trim() || Number.isNaN(Number(amount)) || Number(amount) <= 0) {
      setErrAmount(t('settings.debt.validation.amount_required'));
      return;
    }
    setErrAmount(null);

    const totalNum = Number(installmentsTotal || '1');
    if (
      !installmentsTotal.trim() ||
      Number.isNaN(totalNum) ||
      !Number.isInteger(totalNum) ||
      totalNum < 1
    ) {
      setErrTotal(t('settings.debt.validation.installments_total_invalid'));
      return;
    }
    setErrTotal(null);

    const paidNum = Number(installmentsPaid || '0');
    if (
      Number.isNaN(paidNum) ||
      !Number.isInteger(paidNum) ||
      paidNum < 0 ||
      paidNum > totalNum
    ) {
      setErrPaid(t('settings.debt.validation.installments_paid_invalid'));
      return;
    }
    setErrPaid(null);

    if (isEditing) {
      const d = Number(paymentDay);
      if (!paymentDay.trim() || Number.isNaN(d) || d < 1 || d > 31) {
        setErrDay(t('settings.debt.validation.payment_day_range'));
        return;
      }
      setErrDay(null);
    }

    const basePayload = {
      envelopeId: debtsEnvelopeId,
      description,
      amount,
      installmentsPaid: String(paidNum),
      installmentsTotal: String(totalNum),
      status: 'debt.status.pending' as const,
      debtType,
      creditCardId: debtType === 'CreditCard' ? creditCardId : null,
      startDate: dayjs(startDate).format('YYYY-MM-DD'),
    };

    try {
      if (data) {
        await updateMutation.mutateAsync({
          id: data.id,
          ...basePayload,
          paymentDay,
        });
      } else {
        await createMutation.mutateAsync(basePayload);
      }
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={t('settings.debt.title')}
      onSubmit={handleSubmit}
      submitLabel={data ? t('common.save') : t('common.add')}
      loading={createMutation.isPending || updateMutation.isPending}
      onDelete={
        data
          ? async () => {
              try {
                await deleteMutation.mutateAsync(data.id);
                onClose();
              } catch {
                // handled by mutation onError toast
              }
            }
          : undefined
      }
      deleteLoading={deleteMutation.isPending}
    >
      <FormInput
        testID="debt-description-input"
        label={t('settings.debt.description')}
        value={description}
        onChangeText={setDescription}
        error={errDesc}
      />

      <View style={{ marginBottom: 12 }}>
        <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
          {t('settings.debt.debt_type')}
        </Text>
        <View style={styles.chipsWrap}>
          {selectableDebtTypes.map((dt) => {
            const active = debtType === dt;
            return (
              <TouchableOpacity
                key={dt}
                onPress={() => handleSelectDebtType(dt)}
                style={[
                  styles.optionChip,
                  {
                    backgroundColor: active
                      ? colors.primary.main
                      : colors.background.neutral,
                    borderColor: active ? colors.primary.main : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFF' : colors.text.primary,
                    fontWeight: '600',
                    fontSize: 12,
                  }}
                >
                  {t(`settings.debt.debt_types.${dt}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {hasCreditCard && debtType === 'CreditCard' && (
        <View style={{ marginBottom: 12 }}>
          <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
            {t('settings.debt.credit_card')}
          </Text>
          <View style={styles.chipsWrap}>
            {creditCapableCards.map((card) => {
              const active = creditCardId === card.id;
              return (
                <TouchableOpacity
                  key={card.id}
                  onPress={() => handleSelectCreditCard(card.id)}
                  style={[
                    styles.optionChip,
                    {
                      backgroundColor: active
                        ? colors.primary.main
                        : colors.background.neutral,
                      borderColor: active ? colors.primary.main : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFF' : colors.text.primary,
                      fontWeight: '600',
                      fontSize: 12,
                    }}
                  >
                    {card.name} ({card.flag})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errCard && (
            <Text style={{ color: colors.error.main, fontSize: 12, marginTop: 4 }}>
              {errCard}
            </Text>
          )}
        </View>
      )}

      <CurrencyInput
        testID="debt-amount-input"
        label={t('settings.debt.amount')}
        value={amount}
        onChange={setAmount}
        error={!!errAmount}
        helperText={errAmount}
      />
      <DatePickerField
        label={t('settings.debt.start_date')}
        value={startDate}
        onChange={setStartDate}
      />
      <FormInput
        testID="debt-installments-paid-input"
        label={t('settings.debt.installments_paid')}
        value={installmentsPaid}
        onChangeText={setInstallmentsPaid}
        keyboardType="numeric"
        error={errPaid}
      />
      <FormInput
        testID="debt-installments-total-input"
        label={t('settings.debt.installments_total')}
        value={installmentsTotal}
        onChangeText={setInstallmentsTotal}
        keyboardType="numeric"
        error={errTotal}
      />
      {isEditing && (
        <FormInput
          testID="debt-payment-day-input"
          label={t('settings.debt.payment_day')}
          value={paymentDay}
          onChangeText={setPaymentDay}
          keyboardType="numeric"
          placeholder="1 - 31"
          error={errDay}
        />
      )}
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  fieldTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
});
