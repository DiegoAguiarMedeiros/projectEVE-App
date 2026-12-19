import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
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
  useCreateTransactions,
  useDeleteTransactions,
  useUpdateTransactions,
} from 'src/features/transactions/api/useTransactionsApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import {
  allPaymentMethod,
  filterCardsByPaymentMethod,
  PaymentMethod,
  Transactions,
  TransactionsStatus,
} from 'src/types';
import { fCurrency, translateTransactionDescription } from 'src/utils/format';

export interface TransactionFormModalProps {
  visible: boolean;
  onClose: () => void;
  envelopeId: string;
  envelopeBalance?: number;
  referenceYear?: number;
  referenceMonth?: number;
  data?: Transactions | null;
  supportsEntries?: boolean;
}

type EntryDraft = {
  id?: string;
  amount: string;
  date: Date;
  note: string;
  status: TransactionsStatus;
  paymentMethod: PaymentMethod;
  creditCardId: string;
};

function parseDateValue(value?: string | null): Date {
  if (!value) return new Date();
  const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = dayjs(value);
  return d.isValid() ? new Date(d.year(), d.month(), d.date()) : new Date();
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  visible,
  onClose,
  envelopeId,
  envelopeBalance,
  referenceYear,
  referenceMonth,
  data,
  supportsEntries = true,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const createMutation = useCreateTransactions();
  const updateMutation = useUpdateTransactions();
  const deleteMutation = useDeleteTransactions();
  const { data: creditCardsData } = useListCreditCards();
  const creditCards = useMemo(() => creditCardsData?.data ?? [], [creditCardsData?.data]);

  const [description, setDescription] = useState('');
  const [entries, setEntries] = useState<EntryDraft[]>([
    {
      amount: '',
      date: new Date(),
      note: '',
      status: 'transaction.status.pending',
      paymentMethod: 'envelope.transaction.payment_method.DebitCard',
      creditCardId: '',
    },
  ]);
  const [status, setStatus] = useState<TransactionsStatus>(
    'transaction.status.pending'
  );
  const [errDesc, setErrDesc] = useState<string | null>(null);
  const [errAmount, setErrAmount] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setDescription(
        data
          ? translateTransactionDescription(t, data.description, data.isTranslatable)
          : ''
      );
      const fallbackMethod: PaymentMethod =
        data?.paymentMethod ?? 'envelope.transaction.payment_method.DebitCard';
      const defaultCardId = creditCards[0]?.id ?? '';
      if (supportsEntries && data?.entries && data.entries.length > 0) {
        setEntries(
          data.entries.map((entry) => ({
            id: entry.id,
            amount: String(entry.amount ?? ''),
            date: parseDateValue(entry.date),
            note: entry.note ?? '',
            status: entry.status ?? data.status ?? 'transaction.status.pending',
            paymentMethod: entry.paymentMethod ?? fallbackMethod,
            creditCardId:
              entry.creditCardId ??
              (entry.paymentMethod ? defaultCardId : data.creditCardId ?? defaultCardId),
          }))
        );
      } else {
        setEntries([
          {
            amount: data?.amount ? String(data.amount) : '',
            date: parseDateValue(data?.date),
            note: '',
            status: data?.status ?? 'transaction.status.pending',
            paymentMethod: fallbackMethod,
            creditCardId: data?.creditCardId ?? defaultCardId,
          },
        ]);
      }
      setStatus(data?.status ?? 'transaction.status.pending');
      setErrDesc(null);
      setErrAmount(null);
    }
  }, [visible, data, creditCards, supportsEntries, t]);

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

  const totalAmount = useMemo(
    () =>
      entries.reduce((sum, item) => {
        const val = Number(item.amount);
        return sum + (Number.isNaN(val) ? 0 : val);
      }, 0),
    [entries]
  );

  const handleAddEntry = () => {
    setEntries((prev) => [
      ...prev,
      {
        amount: '',
        date: new Date(),
        note: '',
        status: 'transaction.status.pending',
        paymentMethod: 'envelope.transaction.payment_method.DebitCard',
        creditCardId: creditCards[0]?.id ?? '',
      },
    ]);
  };

  const handleRemoveEntry = (idx: number) => {
    setEntries((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleUpdateEntry = <K extends keyof EntryDraft>(
    idx: number,
    field: K,
    value: EntryDraft[K]
  ) => {
    setEntries((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = async () => {
    if (!description.trim()) {
      setErrDesc(t('envelope.validation.description_required'));
      return;
    }
    setErrDesc(null);

    for (const entry of entries) {
      const val = Number(entry.amount);
      if (!entry.amount.trim() || Number.isNaN(val) || val <= 0) {
        setErrAmount(t('envelope.validation.amount_required'));
        return;
      }
    }
    setErrAmount(null);

    const formattedEntries = entries.map((entry) => {
      const isCardMethod =
        entry.paymentMethod === 'envelope.transaction.payment_method.CreditCard' ||
        entry.paymentMethod === 'envelope.transaction.payment_method.DebitCard';
      return {
        id: entry.id,
        amount: Number(entry.amount),
        date: dayjs(entry.date).format('YYYY-MM-DD'),
        note: entry.note.trim() || undefined,
        status: data && entries.length === 1 ? status : entry.status,
        paymentMethod: entry.paymentMethod,
        creditCardId: isCardMethod ? entry.creditCardId || undefined : undefined,
      };
    });

    const singleEntry =
      formattedEntries.length === 1 ? formattedEntries[0] : undefined;

    const latestDate = entries.reduce<Date>(
      (latest, curr) => (curr.date.getTime() > latest.getTime() ? curr.date : latest),
      entries[0].date
    );
    const isoDate = dayjs(latestDate).format('YYYY-MM-DD');

    try {
      if (data) {
        const unchangedTranslatable =
          !!data.isTranslatable &&
          description.trim() ===
            translateTransactionDescription(t, data.description, data.isTranslatable);
        await updateMutation.mutateAsync({
          id: data.id,
          description: unchangedTranslatable ? data.description : description.trim(),
          amount: String(totalAmount),
          status,
          envelopeId,
          paymentMethod: singleEntry?.paymentMethod,
          creditCardId: singleEntry?.creditCardId,
          date: isoDate,
          referenceYear: data.referenceYear ?? referenceYear,
          referenceMonth: data.referenceMonth ?? referenceMonth,
          type: data.type ?? 'Debit',
          isTranslatable: unchangedTranslatable,
          ...(supportsEntries ? { entries: formattedEntries } : {}),
        });
      } else {
        await createMutation.mutateAsync({
          description: description.trim(),
          amount: String(totalAmount),
          status: 'transaction.status.pending',
          envelopeId,
          paymentMethod: singleEntry?.paymentMethod,
          creditCardId: singleEntry?.creditCardId,
          date: isoDate,
          referenceYear,
          referenceMonth,
          type: 'Debit',
          ...(supportsEntries ? { entries: formattedEntries } : {}),
        });
      }
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const handleDelete = async () => {
    if (!data) return;
    try {
      await deleteMutation.mutateAsync(data.id);
      onClose();
    } catch {
      // handled by mutation onError toast
    }
  };

  const isCompleted = status === 'transaction.status.completed';
  const isReallocation =
    data?.paymentMethod === 'envelope.transaction.payment_method.Reallocation';

  const isDebit = !data || data.type === 'Debit';
  const wasCompleted = data?.status === 'transaction.status.completed';
  const neededAmount = wasCompleted
    ? totalAmount - Number(data.amount)
    : totalAmount;
  const exceedsBalance =
    isDebit &&
    envelopeBalance !== undefined &&
    !Number.isNaN(totalAmount) &&
    neededAmount > 0 &&
    neededAmount > envelopeBalance;

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={
        data
          ? translateTransactionDescription(t, data.description, data.isTranslatable)
          : t('envelope.transaction.tabs.transaction')
      }
      onSubmit={handleSubmit}
      submitLabel={data ? t('common.save') : t('common.add')}
      loading={createMutation.isPending || updateMutation.isPending}
      onDelete={data ? handleDelete : undefined}
      deleteLoading={deleteMutation.isPending}
    >
      <FormInput
        testID="transaction-description-input"
        label={t('envelope.transaction.description')}
        placeholder={t('envelope.transaction.placeholder.description')}
        value={description}
        onChangeText={setDescription}
        error={errDesc}
      />

      {supportsEntries && (
        <View style={styles.entriesHeader}>
          <Text style={[styles.fieldTitle, { color: colors.text.secondary, marginBottom: 0 }]}>
            {t('transaction.entries.section_title')}
          </Text>
          {entries.length > 1 && (
            <Text style={[styles.totalText, { color: colors.primary.main }]}>
              {t('transaction.entries.total')}: {fCurrency(totalAmount)}
            </Text>
          )}
        </View>
      )}

      {entries.map((entry, idx) => (
        <View
          key={entry.id ?? idx}
          style={[
            styles.entryCard,
            entries.length > 1 && {
              backgroundColor: colors.background.neutral,
              borderColor: colors.border,
              borderWidth: 1,
              padding: 10,
              borderRadius: 10,
              marginBottom: 10,
            },
          ]}
        >
          {entries.length > 1 && (
            <View style={styles.entryCardTop}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text.secondary }}>
                #{idx + 1}
              </Text>
              <TouchableOpacity onPress={() => handleRemoveEntry(idx)}>
                <MaterialIcons name="delete-outline" size={18} color={colors.error.main} />
              </TouchableOpacity>
            </View>
          )}

          <CurrencyInput
            testID={idx === 0 ? 'transaction-amount-input' : `transaction-amount-input-${idx}`}
            label={t('envelope.transaction.amount')}
            value={entry.amount}
            onChange={(val) => handleUpdateEntry(idx, 'amount', val)}
            error={!!errAmount && (!entry.amount.trim() || Number(entry.amount) <= 0)}
            helperText={
              !!errAmount && (!entry.amount.trim() || Number(entry.amount) <= 0)
                ? errAmount
                : null
            }
          />

          <DatePickerField
            label={t('envelope.transaction.date')}
            value={entry.date}
            onChange={(d) => handleUpdateEntry(idx, 'date', d)}
          />

          <Text style={[styles.fieldTitle, { color: colors.text.secondary, marginTop: 8 }]}>
            {t('envelope.transaction.payment_method_label')}
          </Text>
          <View style={styles.chipsWrap}>
            {availableMethods.map((m) => {
              const active = entry.paymentMethod === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => handleUpdateEntry(idx, 'paymentMethod', m)}
                  style={[
                    styles.optionChip,
                    {
                      backgroundColor: active
                        ? colors.primary.main
                        : colors.background.paper,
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
            const entryCards = filterCardsByPaymentMethod(
              creditCards,
              entry.paymentMethod
            );
            if (entryCards.length === 0) return null;
            return (
              <View style={{ marginTop: 10 }}>
                <Text style={[styles.fieldTitle, { color: colors.text.secondary }]}>
                  {t(entry.paymentMethod)}
                </Text>
                <View style={styles.chipsWrap}>
                  {entryCards.map((card) => {
                    const active = entry.creditCardId === card.id;
                    return (
                      <TouchableOpacity
                        key={card.id}
                        onPress={() =>
                          handleUpdateEntry(idx, 'creditCardId', card.id)
                        }
                        style={[
                          styles.optionChip,
                          {
                            backgroundColor: active
                              ? colors.primary.main
                              : colors.background.paper,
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

          {entries.length > 1 && (
            <View style={{ marginTop: 10 }}>
              <FormInput
                label={t('transaction.entries.note_label')}
                placeholder={t('transaction.entries.note_placeholder')}
                value={entry.note}
                onChangeText={(txt) => handleUpdateEntry(idx, 'note', txt)}
              />
            </View>
          )}
        </View>
      ))}

      {supportsEntries && (
        <TouchableOpacity
          onPress={handleAddEntry}
          style={[
            styles.addEntryBtn,
            { borderColor: colors.primary.main },
          ]}
        >
          <MaterialIcons name="add" size={18} color={colors.primary.main} />
          <Text style={[styles.addEntryBtnText, { color: colors.primary.main }]}>
            {t('common.add')}
          </Text>
        </TouchableOpacity>
      )}

      {exceedsBalance && (
        <View
          testID="transaction-exceeds-balance-warning"
          style={[
            styles.warningBanner,
            {
              backgroundColor: colors.warning.lighter,
              borderColor: colors.warning.main,
            },
          ]}
        >
          <MaterialIcons
            name="warning-amber"
            size={18}
            color={colors.warning.dark}
            style={{ marginTop: 1 }}
          />
          <Text
            style={[styles.warningBannerText, { color: colors.warning.dark }]}
          >
            {t('envelope.validation.exceeds_balance_warning')}
          </Text>
        </View>
      )}

      {data && entries.length === 1 && (
        <View
          style={[
            styles.statusToggleRow,
            {
              backgroundColor: colors.background.neutral,
              borderColor: isCompleted ? colors.success.main : colors.border,
            },
          ]}
        >
          <View style={styles.statusToggleInfo}>
            <MaterialIcons
              name={isCompleted ? 'check-circle' : 'schedule'}
              size={20}
              color={isCompleted ? colors.success.main : colors.warning.main}
            />
            <Text
              style={[styles.statusToggleLabel, { color: colors.text.primary }]}
            >
              {isCompleted
                ? t('transaction.status.completed')
                : t('transaction.status.pending')}
            </Text>
          </View>
          <Switch
            testID="transaction-status-switch"
            disabled={isReallocation}
            value={isCompleted}
            onValueChange={(val) =>
              setStatus(
                val
                  ? 'transaction.status.completed'
                  : 'transaction.status.pending'
              )
            }
            trackColor={{ false: colors.divider, true: colors.success.light }}
            thumbColor={isCompleted ? colors.success.main : '#FFF'}
          />
        </View>
      )}
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  entriesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  totalText: {
    fontSize: 13,
    fontWeight: '700',
  },
  entryCard: {
    marginBottom: 4,
  },
  entryCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  addEntryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    marginBottom: 14,
  },
  addEntryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  warningBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 14,
  },
  statusToggleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusToggleLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
});
