import React from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { ItemRow } from 'src/shared/ui';
import { HydratedGroupShareDTO, SharedEnvelopeDataDTO } from 'src/types';
import {
  fCurrency,
  fDate,
  hexWithAlpha,
  translateTransactionDescription,
} from 'src/utils/format';

export interface SharedEnvelopeTransactionsModalProps {
  visible: boolean;
  onClose: () => void;
  share: HydratedGroupShareDTO | null;
}

export const SharedEnvelopeTransactionsModal: React.FC<
  SharedEnvelopeTransactionsModalProps
> = ({ visible, onClose, share }) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const safeBottom =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  if (!visible || !share || share.resourceType !== 'envelope') return null;

  const envData = share.data as SharedEnvelopeDataDTO;
  const envColor = envData?.color || colors.primary.main;
  const usedPct = Math.min(Math.max(Number(envData?.used ?? 0), 0), 100);
  const transactions = envData?.transactions ?? [];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
              borderTopColor: envColor,
              paddingBottom: 20 + safeBottom,
            },
          ]}
        >
          <View
            style={[styles.header, { borderBottomColor: colors.divider }]}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <View
                  style={[styles.colorDot, { backgroundColor: envColor }]}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.title, { color: colors.text.primary }]}
                >
                  {envData?.name ? t(envData.name) : share.resourceLabel}
                </Text>
              </View>
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t('groups.share.shared_by', {
                  name: share.ownerName || share.ownerEmail || '',
                })}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <MaterialIcons
                name="close"
                size={22}
                color={colors.text.secondary}
              />
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.summaryBanner,
              { backgroundColor: hexWithAlpha(envColor, 0.12) },
            ]}
          >
            <View style={styles.summaryTopRow}>
              <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                {t('balance')}
              </Text>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: '800',
                  color: colors.text.primary,
                }}
              >
                {fCurrency(envData?.amount ?? 0)}
              </Text>
            </View>
            <View
              style={[
                styles.progressTrack,
                { backgroundColor: hexWithAlpha(envColor, 0.22) },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  { width: `${usedPct}%`, backgroundColor: envColor },
                ]}
              />
            </View>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: colors.text.secondary,
                marginTop: 4,
              }}
            >
              {`${t('groups.share.used_percentage')}: ${Number(usedPct.toFixed(1))}%`}
            </Text>
          </View>

          <ScrollView
            style={{ maxHeight: 380 }}
            contentContainerStyle={styles.listContent}
          >
            {transactions.length === 0 ? (
              <Text
                style={[styles.emptyText, { color: colors.text.secondary }]}
              >
                {t('transaction.empty')}
              </Text>
            ) : (
              transactions.map((tx, idx) => {
                const isDebit = tx.type === 'Debit';
                const isCompleted =
                  tx.status === 'transaction.status.completed';
                return (
                  <ItemRow
                    key={tx.id}
                    hideDivider={idx === transactions.length - 1}
                    avatarBg={
                      isDebit ? colors.error.lighter : colors.success.lighter
                    }
                    avatarIcon={isDebit ? 'arrow-upward' : 'arrow-downward'}
                    avatarIconColor={
                      isDebit ? colors.error.main : colors.success.main
                    }
                    title={translateTransactionDescription(
                      t,
                      tx.description,
                      tx.isTranslatable
                    )}
                    subtitle={
                      <>
                        {tx.date ? (
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {fDate(tx.date)}
                          </Text>
                        ) : null}
                        <View
                          style={[
                            styles.statusBadge,
                            {
                              borderColor: isCompleted
                                ? colors.success.main
                                : colors.warning.main,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: '700',
                              color: isCompleted
                                ? colors.success.main
                                : colors.warning.main,
                            }}
                          >
                            {t(tx.status)}
                          </Text>
                        </View>
                      </>
                    }
                    amount={
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: isDebit
                            ? colors.error.main
                            : colors.success.main,
                        }}
                      >
                        {isDebit ? '−' : '+'} {fCurrency(tx.amount)}
                      </Text>
                    }
                  />
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  card: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderTopWidth: 4,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    flex: 1,
  },
  summaryBanner: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 28,
    fontSize: 13,
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
});
