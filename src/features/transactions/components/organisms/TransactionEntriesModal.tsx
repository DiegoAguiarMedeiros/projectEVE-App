import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
}

export const TransactionEntriesModal: React.FC<TransactionEntriesModalProps> = ({
  visible,
  onClose,
  transaction,
  translatedDescription,
  onEditTransaction,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const safeBottom =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  const updateEntryStatusMutation = useUpdateTransactionEntryStatus();
  const updateStatusMutation = useUpdateStatusTransactions();

  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TransactionEntry | null>(null);

  if (!transaction) return null;

  const isReallocation =
    transaction.paymentMethod ===
    'envelope.transaction.payment_method.Reallocation';

  const entries: TransactionEntry[] =
    transaction.entries && transaction.entries.length > 0
      ? transaction.entries
      : [
          {
            amount: Number(transaction.amount),
            date: transaction.date ?? dayjs().format('YYYY-MM-DD'),
            status: transaction.status,
          },
        ];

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
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.fullModalCard,
              {
                backgroundColor: colors.background.paper,
                borderColor: colors.border,
                paddingBottom: 16 + safeBottom,
              },
            ]}
          >
            {/* Header */}
            <View
              style={[
                styles.modalHeader,
                { borderBottomColor: colors.divider },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 17,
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
                    defaultValue: `${entries.length} lançamentos`,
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
                  size={24}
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
                  {t('debts_page.installments_modal.total', {
                    defaultValue: 'Total',
                  })}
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
                  {t('debts_page.installments_modal.paid', {
                    defaultValue: 'Pago',
                  })}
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
                  {t('debts_page.installments_modal.remaining', {
                    defaultValue: 'Restante',
                  })}
                </Text>
                <Text
                  style={[styles.summaryValue, { color: colors.error.main }]}
                >
                  {fCurrency(remainingValue)}
                </Text>
              </View>
            </View>

            {/* Entries list */}
            <FlatList
              data={entries}
              keyExtractor={(item, idx) => item.id ?? String(idx)}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingHorizontal: 16 }}
              renderItem={({ item, index }) => {
                const entryStatus = item.status ?? transaction.status;
                const isCompleted =
                  entryStatus === 'transaction.status.completed';
                const chipColor = isCompleted
                  ? colors.success.main
                  : colors.warning.main;

                return (
                  <TouchableOpacity
                    disabled={isReallocation || !item.id}
                    onPress={() => {
                      setEditingEntry(item);
                      setQuickEntryOpen(true);
                    }}
                    style={[
                      styles.entryRow,
                      { borderBottomColor: colors.divider },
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
              }}
            />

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
                    {t('transaction.entries.add_button', {
                      defaultValue: 'Adicionar valor/data',
                    })}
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
        </View>
      </Modal>

      <QuickEntryFormModal
        visible={quickEntryOpen}
        onClose={() => {
          setQuickEntryOpen(false);
          setEditingEntry(null);
        }}
        transactionId={transaction.id}
        transactionDescription={translatedDescription}
        entry={editingEntry}
      />
    </>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  fullModalCard: {
    height: '86%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  entryIndex: {
    width: 30,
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
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
});
