import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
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
import { TransactionEntry } from 'src/types';

export interface QuickEntryFormModalProps {
  visible: boolean;
  onClose: () => void;
  transactionId: string;
  transactionDescription: string;
  entry?: TransactionEntry | null;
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
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const addMutation = useAddTransactionEntry();
  const updateMutation = useUpdateTransactionEntry();
  const deleteMutation = useDeleteTransactionEntry();

  const [amount, setAmount] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [note, setNote] = useState('');
  const [errAmount, setErrAmount] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setAmount(entry ? String(entry.amount) : '');
      setSelectedDate(parseEntryDate(entry?.date));
      setNote(entry?.note ?? '');
      setErrAmount(null);
    }
  }, [visible, entry]);

  const handleSubmit = async () => {
    const num = Number(amount);
    if (!amount.trim() || Number.isNaN(num) || num <= 0) {
      setErrAmount(t('envelope.validation.amount_required'));
      return;
    }
    setErrAmount(null);

    const isoDate = dayjs(selectedDate).format('YYYY-MM-DD');
    try {
      if (entry?.id) {
        await updateMutation.mutateAsync({
          transactionId,
          entryId: entry.id,
          amount: num,
          date: isoDate,
          note: note.trim(),
        });
      } else {
        await addMutation.mutateAsync({
          transactionId,
          amount: num,
          date: isoDate,
          note: note.trim() || undefined,
          status: 'transaction.status.pending',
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
      title={
        entry?.id
          ? t('transaction.entries.edit_title', {
              defaultValue: 'Editar lançamento',
            })
          : t('transaction.entries.add_title', {
              defaultValue: 'Novo lançamento',
            })
      }
      onSubmit={handleSubmit}
      submitLabel={entry?.id ? t('common.save') : t('common.add')}
      loading={addMutation.isPending || updateMutation.isPending}
      onDelete={entry?.id ? handleDelete : undefined}
      deleteLoading={deleteMutation.isPending}
    >
      <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
        {transactionDescription}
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

      <FormInput
        testID="entry-note-input"
        label={t('transaction.entries.note_label', {
          defaultValue: 'Observação (opcional)',
        })}
        placeholder={t('transaction.entries.note_placeholder', {
          defaultValue: 'Ex: Ida ao trabalho, aeroporto...',
        })}
        value={note}
        onChangeText={setNote}
      />
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
  },
});
