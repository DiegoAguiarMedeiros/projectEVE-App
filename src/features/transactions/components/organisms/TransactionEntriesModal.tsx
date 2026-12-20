import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppTheme } from 'src/theme';
import { TransactionEntry, Transactions } from 'src/types';
import { fCurrency, hexWithAlpha } from 'src/utils/format';
import {
  useUpdateStatusTransactions,
  useUpdateTransactionEntryStatus,
} from 'src/features/transactions/api/useTransactionsApi';
import { QuickEntryFormModal } from 'src/features/transactions/components/organisms/QuickEntryFormModal';

export interface TransactionEntriesModalProps {
  visible: boolean;
  onClose: () => void;
  transaction: Transactions | null;
  translatedDescription: string;
  onEditTransaction: (tx: Transactions) => void;
  defaultCreditCardId?: string;
}

export const TransactionEntriesModal: React.FC<TransactionEntriesModalProps> = ({
  visible,
  onClose,
  transaction,
  translatedDescription,
  onEditTransaction,
  defaultCreditCardId,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const updateEntryStatusMutation = useUpdateTransactionEntryStatus();
  const updateStatusMutation = useUpdateStatusTransactions();

  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TransactionEntry | null>(null);

  if (!visible || !transaction) return null;

  const isReallocation =
    transaction.paymentMethod ===
    'envelope.transaction.payment_method.Reallocation';

  const allEntries: TransactionEntry[] =
    transaction.entries && transaction.entries.length > 0
      ? transaction.entries
      : [
          {
            amount: Number(transaction.amount),
            date: transaction.date ?? dayjs().format('YYYY-MM-DD'),
            status: transaction.status,
            paymentMethod: transaction.paymentMethod,
            creditCardId: transaction.creditCardId,
            creditCardName: transaction.creditCardName,
          },
        ];

  const entries: TransactionEntry[] = defaultCreditCardId
    ? allEntries.filter((entry) => {
        const entryMethod = entry.paymentMethod ?? transaction.paymentMethod;
        const entryCardId =
          entry.creditCardId ??
          (!entry.paymentMethod ? transaction.creditCardId : undefined);
        return (
          entryCardId === defaultCreditCardId &&
          entryMethod === 'envelope.transaction.payment_method.CreditCard'
        );
      })
    : allEntries;

  const totalValue = entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const paidValue = entries.reduce(
    (sum, e) =>
      sum +
      (e.status === 'transaction.status.completed' ? Number(e.amount) || 0 : 0),
    0
  );
  const remainingValue = Math.max(0, totalValue - paidValue);

  const handleToggleEntryStatus = (entry: TransactionEntry) => {
    if (isReallocation) return;
    const entryStatus = entry.status ?? transaction.status;
    const nextStatus =
      entryStatus === 'transaction.status.completed'
        ? 'transaction.status.pending'
        : 'transaction.status.completed';

    if (entry.id) {
      updateEntryStatusMutation.mutate({
        transactionId: transaction.id,
        entryId: entry.id,
        status: nextStatus,
      });
    } else {
      updateStatusMutation.mutate({
        id: transaction.id,
        status: nextStatus,
      });
    }
  };

  return (
    <>
      <View style={styles.panelContainer}>
        {/* Header */}
        <View
          style={[
            styles.panelHeader,
            { borderBottomColor: colors.divider },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '800',
                color: colors.text.primary,
              }}
              numberOfLines={1}
            >
              {translatedDescription}
            </Text>
            <Text style={{ fontSize: 12, color: colors.text.secondary }}>
              {t('transaction.entries.count', {
                count: entries.length,
              })}{' '}
              - {fCurrency(totalValue)}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons
              name="close"
              size={22}
              color={colors.text.secondary}
            />
          </TouchableOpacity>
        </View>

        {/* Summary cards: Total / Pago / Restante */}
        <View style={styles.summaryRow}>
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: colors.background.neutral },
            ]}
          >
            <Text
              style={[styles.summaryLabel, { color: colors.text.secondary }]}
            >
              {t('debts_page.installments_modal.total')}
            </Text>
            <Text
              style={[styles.summaryValue, { color: colors.text.primary }]}
            >
              {fCurrency(totalValue)}
            </Text>
          </View>

          <View
            style={[
              styles.summaryCard,
              { backgroundColor: hexWithAlpha(colors.success.main, 0.14) },
            ]}
          >
            <Text
              style={[styles.summaryLabel, { color: colors.text.secondary }]}
            >
              {t('debts_page.installments_modal.paid')}
            </Text>
            <Text
              style={[styles.summaryValue, { color: colors.success.main }]}
            >
              {fCurrency(paidValue)}
            </Text>
          </View>

          <View
            style={[
              styles.summaryCard,
              { backgroundColor: hexWithAlpha(colors.error.main, 0.14) },
            ]}
          >
            <Text
              style={[styles.summaryLabel, { color: colors.text.secondary }]}
            >
              {t('debts_page.installments_modal.remaining')}
            </Text>
            <Text
              style={[styles.summaryValue, { color: colors.error.main }]}
            >
              {fCurrency(remainingValue)}
            </Text>
          </View>
        </View>

        {/* Entries list */}
        <View>
          {entries.map((item, index) => {
            const rawEntryStatus = item.status ?? transaction.status;
            const isEntryOverdue =
              rawEntryStatus === 'transaction.status.overdue' ||
              (rawEntryStatus === 'transaction.status.pending' &&
                !!item.date &&
                dayjs(item.date).isBefore(dayjs(), 'day'));
            const entryStatus = isEntryOverdue
              ? 'transaction.status.overdue'
              : rawEntryStatus;
            const isCompleted =
              entryStatus === 'transaction.status.completed';
            const chipColor = isCompleted
              ? colors.success.main
              : isEntryOverdue
              ? colors.error.main
              : colors.warning.main;
            const entryPaymentLabel =
              item.creditCardName ??
              (item.paymentMethod ? t(item.paymentMethod) : null);

            return (
              <TouchableOpacity
                key={item.id ?? String(index)}
                disabled={isReallocation || !item.id}
                onPress={() => {
                  setEditingEntry(item);
                  setQuickEntryOpen(true);
                }}
                style={[
                  styles.entryRow,
                  index < entries.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.divider,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.entryIndex,
                    { color: colors.text.secondary },
                  ]}
                >
                  #{index + 1}
                </Text>

                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '600',
                      color: colors.text.primary,
                    }}
                  >
                    {dayjs(item.date).format('DD/MM/YYYY')}
                  </Text>
                  {!!entryPaymentLabel && (
                    <Text
                      style={{ fontSize: 11, color: colors.text.secondary }}
                      numberOfLines={1}
                    >
                      {entryPaymentLabel}
                    </Text>
                  )}
                  {!!item.note && (
                    <Text
                      style={{ fontSize: 11, color: colors.text.secondary }}
                      numberOfLines={1}
                    >
                      {item.note}
                    </Text>
                  )}
                </View>

                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    color: colors.text.primary,
                    marginRight: 10,
                  }}
                >
                  {fCurrency(item.amount)}
                </Text>

                <TouchableOpacity
                  disabled={isReallocation}
                  onPress={() => handleToggleEntryStatus(item)}
                  style={[
                    styles.badgeChip,
                    {
                      borderColor: chipColor,
                      backgroundColor: isCompleted
                        ? hexWithAlpha(colors.success.main, 0.14)
                        : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '700',
                      color: chipColor,
                    }}
                  >
                    {t(entryStatus)}
                  </Text>
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Footer actions */}
        <View
          style={[
            styles.footerRow,
            { borderTopColor: colors.divider },
          ]}
        >
          {!isReallocation && (
            <TouchableOpacity
              onPress={() => {
                setEditingEntry(null);
                setQuickEntryOpen(true);
              }}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary.main },
              ]}
            >
              <MaterialIcons name="add" size={18} color="#FFF" />
              <Text style={styles.primaryBtnText}>
                {t('common.add')}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => {
              onClose();
              onEditTransaction(transaction);
            }}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.background.neutral,
                borderColor: colors.border,
              },
            ]}
          >
            <MaterialIcons
              name="edit"
              size={16}
              color={colors.text.primary}
            />
            <Text
              style={{
                color: colors.text.primary,
                fontSize: 13,
                fontWeight: '700',
              }}
            >
              {t('common.edit')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <QuickEntryFormModal
        visible={quickEntryOpen}
        onClose={() => {
          setQuickEntryOpen(false);
          setEditingEntry(null);
        }}
        transactionId={transaction.id}
        transactionDescription={translatedDescription}
        entry={editingEntry}
        defaultCreditCardId={defaultCreditCardId}
        hidePaymentMethod={!editingEntry && Boolean(defaultCreditCardId)}
      />
    </>
  );
};

const styles = StyleSheet.create({
  panelContainer: {
    width: '100%',
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  entryIndex: {
    width: 28,
    fontSize: 12,
    fontWeight: '700',
  },
  badgeChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    marginTop: 4,
    borderTopWidth: 1,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
