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
  useAddTransactionEntry,
  useDeleteTransactionEntry,
  useUpdateTransactionEntry,
} from 'src/features/transactions/api/useTransactionsApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import {
  allPaymentMethod,
  filterCardsByPaymentMethod,
  PaymentMethod,
  TransactionEntry,
} from 'src/types';

export interface QuickEntryFormModalProps {
  visible: boolean;
  onClose: () => void;
  transactionId: string;
  transactionDescription: string;
  entry?: TransactionEntry | null;
  defaultCreditCardId?: string;
  hidePaymentMethod?: boolean;
}

function parseEntryDate(value?: string | null): Date {
  if (!value) return new Date();
  const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = dayjs(value);
  return d.isValid() ? new Date(d.year(), d.month(), d.date()) : new Date();
}

export const QuickEntryFormModal: React.FC<QuickEntryFormModalProps> = ({
  visible,
  onClose,
  transactionId,
  transactionDescription,
  entry,
  defaultCreditCardId,
  hidePaymentMethod = false,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const addMutation = useAddTransactionEntry();
  const updateMutation = useUpdateTransactionEntry();
  const deleteMutation = useDeleteTransactionEntry();
  const { data: creditCardsData } = useListCreditCards();
  const creditCards = useMemo(
    () => creditCardsData?.data ?? [],
    [creditCardsData?.data]
  );

  const [amount, setAmount] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    'envelope.transaction.payment_method.DebitCard'
  );
  const [creditCardId, setCreditCardId] = useState('');
  const [errAmount, setErrAmount] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setAmount(entry ? String(entry.amount) : '');
      setSelectedDate(parseEntryDate(entry?.date));
      setNote(entry?.note ?? '');
      setPaymentMethod(
        entry?.paymentMethod ??
          (defaultCreditCardId
            ? 'envelope.transaction.payment_method.CreditCard'
            : 'envelope.transaction.payment_method.DebitCard')
      );
      setCreditCardId(entry?.creditCardId ?? defaultCreditCardId ?? '');
      setErrAmount(null);
    }
  }, [visible, entry, defaultCreditCardId]);

  useEffect(() => {
    if (visible && !creditCardId && creditCards.length > 0) {
      setCreditCardId(creditCards[0].id);
    }
  }, [visible, creditCardId, creditCards]);

  const availableMethods = allPaymentMethod.filter((m) => {
    if (m === 'envelope.transaction.payment_method.Reallocation') return false;
    if (
      m === 'envelope.transaction.payment_method.CreditCard' &&
      filterCardsByPaymentMethod(creditCards, m).length === 0
    ) {
      return false;
    }
    return true;
  });

  const handleSubmit = async () => {
    const num = Number(amount);
    if (!amount.trim() || Number.isNaN(num) || num <= 0) {
      setErrAmount(t('envelope.validation.amount_required'));
      return;
    }
    setErrAmount(null);

    const isoDate = dayjs(selectedDate).format('YYYY-MM-DD');
    const isCardMethod =
      paymentMethod === 'envelope.transaction.payment_method.CreditCard' ||
      paymentMethod === 'envelope.transaction.payment_method.DebitCard';
    try {
      if (entry?.id) {
        await updateMutation.mutateAsync({
          transactionId,
          entryId: entry.id,
          amount: num,
          date: isoDate,
          note: note.trim(),
          paymentMethod,
          creditCardId: isCardMethod ? creditCardId || null : null,
        });
      } else {
        await addMutation.mutateAsync({
          transactionId,
          amount: num,
          date: isoDate,
          note: note.trim() || undefined,
          status: 'transaction.status.pending',
          paymentMethod,
          creditCardId: isCardMethod ? creditCardId || undefined : undefined,
        });
      }
      onClose();
    } catch {
      // handled by mutation toast
    }
  };

  const handleDelete = async () => {
    if (!entry?.id) return;
    try {
      await deleteMutation.mutateAsync({
        transactionId,
        entryId: entry.id,
      });
      onClose();
    } catch {
      // handled by mutation toast
    }
  };

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={transactionDescription}
      onSubmit={handleSubmit}
      submitLabel={entry?.id ? t('common.save') : t('common.add')}
      loading={addMutation.isPending || updateMutation.isPending}
      onDelete={entry?.id ? handleDelete : undefined}
      deleteLoading={deleteMutation.isPending}
    >
      <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
        {entry?.id
          ? t('transaction.entries.edit_title')
          : t('transaction.entries.add_title')}
      </Text>

      <CurrencyInput
        testID="entry-amount-input"
        label={t('envelope.transaction.amount')}
        value={amount}
        onChange={setAmount}
        error={!!errAmount}
        helperText={errAmount}
      />

      <DatePickerField
        label={t('envelope.transaction.date')}
        value={selectedDate}
        onChange={setSelectedDate}
      />

      {!hidePaymentMethod && (
        <>
          <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
            {t('envelope.transaction.payment_method_label')}
          </Text>
          <View style={styles.chipsWrap}>
            {availableMethods.map((m) => {
              const active = paymentMethod === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPaymentMethod(m)}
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
                    {t(m)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {(() => {
            const filteredCards = filterCardsByPaymentMethod(
              creditCards,
              paymentMethod
            );
            if (filteredCards.length === 0) return null;
            return (
              <View style={{ marginTop: 12 }}>
                <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
                  {t(paymentMethod)}
                </Text>
                <View style={styles.chipsWrap}>
                  {filteredCards.map((card) => {
                    const active = creditCardId === card.id;
                    return (
                      <TouchableOpacity
                        key={card.id}
                        onPress={() => setCreditCardId(card.id)}
                        style={[
                          styles.optionChip,
                          {
                            backgroundColor: active
                              ? colors.primary.main
                              : colors.background.neutral,
                            borderColor: active
                              ? colors.primary.main
                              : colors.border,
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
              </View>
            );
          })()}
        </>
      )}

      <View style={{ marginTop: 12 }}>
        <FormInput
          testID="entry-note-input"
          label={t('transaction.entries.note_label')}
          placeholder={t('transaction.entries.note_placeholder')}
          value={note}
          onChangeText={setNote}
        />
      </View>
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
  },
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
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
});
