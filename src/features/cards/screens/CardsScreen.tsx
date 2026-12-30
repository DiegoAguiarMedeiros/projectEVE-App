import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppTheme } from 'src/theme';
import { ItemRow } from 'src/shared/ui';
import { UnsyncedBadge } from 'src/offline/components/UnsyncedBadge';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import { useListEnvelopesWithAmount } from 'src/features/envelopes/api/useEnvelopesApi';
import {
  useCardsMonthlySummary,
  useListTransactionsByCard,
  useUpdateStatusTransactions,
} from 'src/features/transactions/api/useTransactionsApi';
import { TransactionsListSkeleton } from 'src/features/transactions/components/molecules/TransactionsListSkeleton';
import { TransactionFormModal } from 'src/features/transactions/components/organisms/TransactionFormModal';
import { TransactionEntriesModal } from 'src/features/transactions/components/organisms/TransactionEntriesModal';
import { groupTransactionsByDate } from 'src/features/transactions/utils/groupTransactionsByDate';
import {
  CreditCards,
  Flags,
  TransactionEntry,
  Transactions,
} from 'src/types';
import {
  fCurrency,
  getContrastColor,
  hexWithAlpha,
  translateTransactionDescription,
} from 'src/utils/format';

const FLAG_COLORS: Record<Flags, string> = {
  Visa: '#1A4D8F',
  Mastercard: '#D64531',
  Elo: '#00897B',
  Hipercard: '#B71C1C',
  'American Express': '#0277BD',
  'Diners Club': '#455A64',
};

function getCardColor(card?: CreditCards | null): string {
  if (!card) return '#1877F2';
  return card.color || FLAG_COLORS[card.flag] || '#1877F2';
}

const CARD_GAP = 14;

export const CardsScreen: React.FC = () => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { month, year } = useSelectedMonthYearStore();

  const cardWidth = Math.min(windowWidth * 0.72, 270);
  const snapInterval = cardWidth + CARD_GAP;
  const sidePadding = (windowWidth - cardWidth) / 2;

  const carouselRef = useRef<ScrollView>(null);
  const hasInitializedScroll = useRef(false);

  const { data: cardsRes, isLoading } = useListCreditCards();
  const cards = useMemo(
    () => (cardsRes?.data ?? []).filter((card) => card.type !== 'Debit'),
    [cardsRes?.data]
  );
  const { data: envelopes = [] } = useListEnvelopesWithAmount(year, month);
  const { data: cardsSummary } = useCardsMonthlySummary(year, month);

  const [activeIdx, setActiveIdx] = useState(0);
  const [txFilter, setTxFilter] = useState<'both' | 'Debit' | 'Credit'>('both');
  const [addTxOpen, setAddTxOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transactions | null>(null);
  const [selectedModalTxId, setSelectedModalTxId] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (activeIdx >= cards.length && cards.length > 0) {
      setActiveIdx(0);
      carouselRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [cards.length, activeIdx]);

  const handleCarouselContentSizeChange = () => {
    if (!hasInitializedScroll.current && cards.length > 0) {
      hasInitializedScroll.current = true;
      const safeIndex = Math.min(Math.max(activeIdx, 0), cards.length - 1);
      carouselRef.current?.scrollTo({
        x: safeIndex * snapInterval,
        animated: false,
      });
    }
  };

  const handleCarouselMomentumEnd = (
    e: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    if (cards.length === 0) return;
    const offsetX = e.nativeEvent.contentOffset.x;
    const nextIndex = Math.min(
      Math.max(Math.round(offsetX / snapInterval), 0),
      cards.length - 1
    );
    if (nextIndex !== activeIdx) {
      setActiveIdx(nextIndex);
    }
  };

  const handleSelectCard = (idx: number) => {
    setActiveIdx(idx);
    carouselRef.current?.scrollTo({
      x: idx * snapInterval,
      animated: true,
    });
  };

  const activeCard = cards[activeIdx] ?? null;
  const activeCardId = activeCard?.id ?? '';
  const activeColor = getCardColor(activeCard);

  useEffect(() => {
    setSelectedModalTxId(null);
  }, [activeCardId]);

  const {
    data: txRes,
    isLoading: txLoading,
    isFetching: txFetching,
  } = useListTransactionsByCard(
    activeCardId,
    year,
    month,
    txFilter === 'both' ? undefined : { type: txFilter }
  );

  const updateStatusMutation = useUpdateStatusTransactions();

  const selectedModalTx = useMemo(
    () =>
      (txRes?.data ?? []).find((tx) => tx.id === selectedModalTxId) ?? null,
    [txRes?.data, selectedModalTxId]
  );

  const getTranslatedDescription = (desc: string, isTranslatable?: boolean) =>
    translateTransactionDescription(t, desc, isTranslatable);

  const groupedTransactions = useMemo(
    () => groupTransactionsByDate(txRes?.data ?? [], t),
    [txRes?.data, t]
  );

  const isLoadingList =
    txLoading || (txFetching && groupedTransactions.length === 0);

  if (isLoading) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: colors.background.default },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary.main} />
      </View>
    );
  }

  if (cards.length === 0) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: colors.background.default, padding: 24 },
        ]}
      >
        <MaterialIcons
          name="credit-card"
          size={52}
          color={colors.text.disabled}
        />
        <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>
          {t('cards_page.empty_title')}
        </Text>
        <Text style={[styles.emptySub, { color: colors.text.secondary }]}>
          {t('cards_page.empty_subtitle')}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background.default }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          styles.cardsScrollContent,
          isLoadingList && styles.cardsScrollContentLoading,
        ]}
      >
        {/* Horizontal card carousel (identical snap behavior to EnvelopesScreen) */}
        <ScrollView
          ref={carouselRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={snapInterval}
          snapToAlignment="start"
          disableIntervalMomentum
          onMomentumScrollEnd={handleCarouselMomentumEnd}
          onContentSizeChange={handleCarouselContentSizeChange}
          style={styles.carouselScroll}
          contentContainerStyle={[
            styles.carouselContainer,
            { paddingHorizontal: sidePadding },
          ]}
        >
          {cards.map((card, idx) => {
            const isActive = idx === activeIdx;
            const bg = getCardColor(card);
            const cardTextColor = getContrastColor(bg);
            const cardMutedBg =
              cardTextColor === '#FFFFFF'
                ? 'rgba(255,255,255,0.22)'
                : 'rgba(0,0,0,0.12)';
            const summary = cardsSummary?.[card.id];
            const typeLabel =
              card.type === 'Both'
                ? t('cards_page.types.both')
                : t('cards_page.types.credit');

            return (
              <TouchableOpacity
                key={card.id}
                activeOpacity={0.9}
                onPress={() => handleSelectCard(idx)}
                style={[
                  styles.creditCard,
                  {
                    width: cardWidth,
                    marginRight: idx < cards.length - 1 ? CARD_GAP : 0,
                    backgroundColor: bg,
                    opacity: isActive ? 1 : 0.78,
                    borderWidth: isActive ? 2 : 1,
                    borderColor: isActive
                      ? 'rgba(255,255,255,0.85)'
                      : 'rgba(255,255,255,0.2)',
                  },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <View style={styles.cardFlagRow}>
                    <MaterialIcons
                      name="credit-card"
                      size={16}
                      color={cardTextColor}
                    />
                    <Text
                      style={[styles.cardFlagText, { color: cardTextColor }]}
                    >
                      {card.flag}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.cardTypePill,
                      { backgroundColor: cardMutedBg },
                    ]}
                  >
                    <Text
                      style={[styles.cardTypeText, { color: cardTextColor }]}
                    >
                      {typeLabel}
                    </Text>
                  </View>
                </View>

                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text
                      style={[styles.cardName, { color: cardTextColor }]}
                      numberOfLines={1}
                    >
                      {card.name}
                    </Text>
                    <UnsyncedBadge entityId={card.id} compact />
                  </View>
                  {(card.closingDay || card.dueDay) && (
                    <Text
                      style={[
                        styles.cardDays,
                        { color: cardTextColor, opacity: 0.85 },
                      ]}
                      numberOfLines={1}
                    >
                      {card.closingDay
                        ? t('cards_page.closing_day', { day: card.closingDay })
                        : ''}
                      {card.closingDay && card.dueDay ? ' • ' : ''}
                      {card.dueDay
                        ? t('cards_page.due_day', { day: card.dueDay })
                        : ''}
                    </Text>
                  )}
                </View>

                <View style={styles.cardBottomRow}>
                  <Text style={[styles.cardTotal, { color: cardTextColor }]}>
                    {fCurrency(summary?.total ?? 0)}
                  </Text>
                  <Text
                    style={[
                      styles.cardCount,
                      { color: cardTextColor, opacity: 0.85 },
                    ]}
                  >
                    {t('cards_page.transactions_count', {
                      count: summary?.count ?? 0,
                    })}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Filter tabs (same layout as EnvelopesScreen) */}
        <View style={styles.filterRow}>
          {(['both', 'Debit', 'Credit'] as const).map((filterVal) => {
            const active = txFilter === filterVal;
            const label =
              filterVal === 'both'
                ? t('table_toolbar.all')
                : filterVal === 'Debit'
                ? t('table_toolbar.debit')
                : t('table_toolbar.credit');
            return (
              <TouchableOpacity
                key={filterVal}
                onPress={() => setTxFilter(filterVal)}
                style={[
                  styles.filterTab,
                  {
                    backgroundColor: active
                      ? activeColor
                      : colors.background.paper,
                    borderColor: active ? activeColor : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active
                      ? getContrastColor(activeColor)
                      : colors.text.secondary,
                    fontWeight: '700',
                    fontSize: 13,
                  }}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Transactions list */}
        <View
          style={[
            styles.listCard,
            isLoadingList && styles.listCardFullHeight,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
              borderTopWidth: 3,
              borderTopColor: activeColor,
            },
          ]}
        >
          {isLoadingList ? (
            <TransactionsListSkeleton />
          ) : selectedModalTx ? (
            <TransactionEntriesModal
              visible={!!selectedModalTx}
              onClose={() => setSelectedModalTxId(null)}
              transaction={selectedModalTx}
              translatedDescription={getTranslatedDescription(
                selectedModalTx.description,
                selectedModalTx.isTranslatable
              )}
              onEditTransaction={(tx) => setEditingTx(tx)}
              defaultCreditCardId={activeCard?.id}
            />
          ) : groupedTransactions.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.text.secondary }]}>
              {t('transaction.empty')}
            </Text>
          ) : (
            groupedTransactions.map(([dateKey, group]) => (
              <View key={dateKey} style={{ marginBottom: 10 }}>
                <View style={styles.dateHeaderRow}>
                  <View
                    style={[
                      styles.dateHeaderLine,
                      { backgroundColor: colors.divider },
                    ]}
                  />
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: colors.text.disabled,
                    }}
                  >
                    {group.label}
                  </Text>
                  <View
                    style={[
                      styles.dateHeaderLine,
                      { backgroundColor: colors.divider },
                    ]}
                  />
                </View>

                {group.items.map((tx, idx) => {
                  const isDebit = tx.type === 'Debit';
                  const isCompleted =
                    tx.status === 'transaction.status.completed';
                  const isOverdue =
                    tx.status === 'transaction.status.overdue' ||
                    (tx.status === 'transaction.status.pending' &&
                      !!tx.date &&
                      dayjs(tx.date).isBefore(dayjs(), 'day'));
                  const effectiveStatus = isOverdue
                    ? 'transaction.status.overdue'
                    : tx.status;
                  const isReallocation =
                    tx.paymentMethod ===
                    'envelope.transaction.payment_method.Reallocation';
                  const env = envelopes.find((e) => e.id === tx.envelopeId);
                  const envColor = env?.color || colors.primary.main;
                  const supportsEntries =
                    env?.name !== 'debts' && env?.name !== 'goals';
                  const allTxEntries: TransactionEntry[] =
                    tx.entries && tx.entries.length > 0
                      ? tx.entries
                      : [
                          {
                            amount: Number(tx.amount),
                            date: tx.date ?? dayjs().format('YYYY-MM-DD'),
                            status: tx.status,
                            paymentMethod: tx.paymentMethod,
                            creditCardId: tx.creditCardId,
                          },
                        ];
                  const txEntries: TransactionEntry[] = activeCardId
                    ? allTxEntries.filter((entry) => {
                        const entryMethod =
                          entry.paymentMethod ?? tx.paymentMethod;
                        const entryCardId =
                          entry.creditCardId ??
                          (!entry.paymentMethod ? tx.creditCardId : undefined);
                        return (
                          entryCardId === activeCardId &&
                          entryMethod ===
                            'envelope.transaction.payment_method.CreditCard'
                        );
                      })
                    : allTxEntries;
                  const displayAmount = activeCardId
                    ? Math.round(
                        txEntries.reduce(
                          (sum, e) => sum + (Number(e.amount) || 0),
                          0
                        ) * 100
                      ) / 100
                    : Number(tx.amount);
                  const entryCount = txEntries.length;
                  const paidCount = txEntries.filter(
                    (e) => e.status === 'transaction.status.completed'
                  ).length;
                  const isPartiallyPaid =
                    entryCount > 1 && paidCount > 0 && paidCount < entryCount;
                  const translatedDesc = getTranslatedDescription(
                    tx.description,
                    tx.isTranslatable
                  );

                  return (
                    <ItemRow
                      key={tx.id}
                      entityId={tx.id}
                      hideDivider={idx === group.items.length - 1}
                      avatarBg={
                        isDebit ? colors.error.lighter : colors.success.lighter
                      }
                      avatarIcon={isDebit ? 'arrow-upward' : 'arrow-downward'}
                      avatarIconColor={
                        isDebit ? colors.error.main : colors.success.main
                      }
                      title={translatedDesc}
                      subtitle={
                        <>
                          {env && (
                            <View
                              style={[
                                styles.envBadge,
                                {
                                  borderColor: envColor,
                                  backgroundColor: hexWithAlpha(envColor, 0.12),
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  color: envColor,
                                }}
                              >
                                {t(env.name)}
                              </Text>
                            </View>
                          )}
                          {supportsEntries && entryCount > 1 && (
                            <View
                              style={[
                                styles.statusChip,
                                {
                                  borderColor: isPartiallyPaid
                                    ? colors.info.main
                                    : colors.border,
                                  backgroundColor: colors.background.neutral,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  color: isPartiallyPaid
                                    ? colors.info.main
                                    : colors.text.secondary,
                                }}
                              >
                                {isPartiallyPaid
                                  ? t('transaction.entries.paid_ratio', {
                                      paid: paidCount,
                                      total: entryCount,
                                    })
                                  : t('transaction.entries.count', {
                                      count: entryCount,
                                    })}
                              </Text>
                            </View>
                          )}
                          {tx.splitInfo?.role === 'owner' &&
                            tx.splitInfo.participants &&
                            tx.splitInfo.participants.length > 0 && (() => {
                              const paidSplits = tx.splitInfo.participants.filter(
                                (p) => p.status === 'paid'
                              ).length;
                              const totalSplits = tx.splitInfo.participants.length;
                              const allPaid = paidSplits === totalSplits;
                              const participantNames = tx.splitInfo.participants
                                .map((p) => p.participantName)
                                .filter(Boolean)
                                .join(', ');
                              const badgeColor = allPaid
                                ? colors.success.main
                                : colors.info.main;
                              return (
                                <View
                                  style={[
                                    styles.statusChip,
                                    {
                                      borderColor: badgeColor,
                                      backgroundColor: hexWithAlpha(badgeColor, 0.12),
                                    },
                                  ]}
                                >
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      fontWeight: '700',
                                      color: badgeColor,
                                    }}
                                  >
                                    {t('bill_split.badge_owner', {
                                      names: participantNames,
                                      paid: paidSplits,
                                      total: totalSplits,
                                    })}
                                  </Text>
                                </View>
                              );
                            })()}
                          {tx.splitInfo?.role === 'participant' && (
                            <View
                              style={[
                                styles.statusChip,
                                {
                                  borderColor: colors.primary.main,
                                  backgroundColor: hexWithAlpha(colors.primary.main, 0.12),
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '700',
                                  color: colors.primary.main,
                                }}
                              >
                                {t('bill_split.badge_participant', {
                                  name: tx.splitInfo.ownerName || '',
                                })}
                              </Text>
                            </View>
                          )}
                          <TouchableOpacity
                            disabled={isReallocation}
                            onPress={() =>
                              updateStatusMutation.mutate({
                                id: tx.id,
                                status: isCompleted
                                  ? 'transaction.status.pending'
                                  : 'transaction.status.completed',
                              })
                            }
                            style={[
                              styles.statusChip,
                              {
                                borderColor: isCompleted
                                  ? colors.success.main
                                  : supportsEntries && isPartiallyPaid
                                  ? colors.info.main
                                  : isOverdue
                                  ? colors.error.main
                                  : colors.warning.main,
                                backgroundColor: isCompleted
                                  ? colors.success.lighter
                                  : supportsEntries && isPartiallyPaid
                                  ? hexWithAlpha(colors.info.main, 0.14)
                                  : isOverdue
                                  ? hexWithAlpha(colors.error.main, 0.14)
                                  : 'transparent',
                              },
                            ]}
                          >
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '700',
                                color: isCompleted
                                  ? colors.success.dark
                                  : supportsEntries && isPartiallyPaid
                                  ? colors.info.main
                                  : isOverdue
                                  ? colors.error.main
                                  : colors.warning.main,
                              }}
                            >
                              {supportsEntries && isPartiallyPaid
                                ? t('transaction.entries.partial')
                                : t(effectiveStatus)}
                            </Text>
                          </TouchableOpacity>
                        </>
                      }
                      amount={
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: '700',
                            color: isDebit
                              ? colors.error.main
                              : colors.success.main,
                          }}
                        >
                          {isDebit ? '−' : '+'} {fCurrency(displayAmount)}
                        </Text>
                      }
                      onPress={() =>
                        supportsEntries && entryCount > 1
                          ? setSelectedModalTxId(tx.id)
                          : setEditingTx(tx)
                      }
                    />
                  );
                })}
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {activeCard && envelopes.length > 0 && (
        <TouchableOpacity
          testID="cards-add-transaction-fab"
          style={[styles.mainFab, { backgroundColor: colors.primary.main }]}
          onPress={() => {
            setEditingTx(null);
            setAddTxOpen(true);
          }}
        >
          <MaterialIcons name="add" size={26} color="#FFF" />
        </TouchableOpacity>
      )}

      <TransactionFormModal
        visible={addTxOpen || !!editingTx}
        onClose={() => {
          setAddTxOpen(false);
          setEditingTx(null);
        }}
        envelopeId={editingTx?.envelopeId || envelopes[0]?.id || ''}
        envelopes={envelopes}
        showEnvelopeSelector
        defaultCreditCardId={activeCard?.id}
        hidePaymentMethod={!editingTx}
        referenceYear={year}
        referenceMonth={month}
        data={editingTx}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 90,
  },
  cardsScrollContent: {
    flexGrow: 1,
  },
  cardsScrollContentLoading: {
    paddingBottom: 16,
  },
  carouselScroll: {
    flexGrow: 0,
    marginHorizontal: -16,
    marginBottom: 14,
  },
  carouselContainer: {
    paddingVertical: 8,
  },
  creditCard: {
    height: 132,
    borderRadius: 14,
    padding: 14,
    justifyContent: 'space-between',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardFlagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardFlagText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  cardTypePill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  cardTypeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  cardName: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  cardDays: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    marginTop: 2,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  cardTotal: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  cardCount: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  listCard: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  listCardFullHeight: {
    flex: 1,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 30,
    fontSize: 14,
  },
  dateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 6,
  },
  dateHeaderLine: {
    flex: 1,
    height: 1,
  },
  envBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusChip: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mainFab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
});
