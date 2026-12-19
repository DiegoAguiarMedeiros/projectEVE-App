import React, { useEffect, useRef, useState } from 'react';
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
import { useAppTheme } from 'src/theme';
import { ItemRow } from 'src/shared/ui';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import { useListEnvelopes } from 'src/features/envelopes/api/useEnvelopesApi';
import {
  useCardsMonthlySummary,
  useListTransactionsByCard,
} from 'src/features/transactions/api/useTransactionsApi';
import { CreditCards, Flags } from 'src/types';
import {
  fCurrency,
  fDate,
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

const CARD_GAP = 12;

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
  const cards = cardsRes?.data ?? [];
  const { data: envelopes = [] } = useListEnvelopes();
  const { data: cardsSummary } = useCardsMonthlySummary(year, month);

  const [activeIdx, setActiveIdx] = useState(0);
  const [txFilter, setTxFilter] = useState<'both' | 'Debit' | 'Credit'>('both');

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
  const activeColor = getCardColor(activeCard);

  const { data: txRes, isLoading: txLoading } = useListTransactionsByCard(
    activeCard?.id ?? '',
    year,
    month,
    txFilter === 'both' ? undefined : { type: txFilter }
  );

  const transactions = txRes?.data ?? [];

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
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background.default }}
      contentContainerStyle={{ paddingBottom: 28 }}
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
        contentContainerStyle={{
          paddingHorizontal: sidePadding,
          paddingVertical: 14,
        }}
      >
        {cards.map((card, idx) => {
          const isActive = idx === activeIdx;
          const bg = getCardColor(card);
          const summary = cardsSummary?.[card.id];
          const typeLabel =
            card.type === 'Debit'
              ? t('cards_page.types.debit')
              : card.type === 'Both'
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
                  <MaterialIcons name="credit-card" size={16} color="#FFF" />
                  <Text style={styles.cardFlagText}>{card.flag}</Text>
                </View>
                <View style={styles.cardTypePill}>
                  <Text style={styles.cardTypeText}>{typeLabel}</Text>
                </View>
              </View>

              <View>
                <Text style={styles.cardName} numberOfLines={1}>
                  {card.name}
                </Text>
                {(card.closingDay || card.dueDay) && (
                  <Text style={styles.cardDays} numberOfLines={1}>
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
                <Text style={styles.cardTotal}>
                  {fCurrency(summary?.total ?? 0)}
                </Text>
                <Text style={styles.cardCount}>
                  {t('cards_page.transactions_count', {
                    count: summary?.count ?? 0,
                  })}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Filter pills */}
      <View style={styles.filterRow}>
        {(['both', 'Debit', 'Credit'] as const).map((f) => {
          const active = txFilter === f;
          return (
            <TouchableOpacity
              key={f}
              onPress={() => setTxFilter(f)}
              style={[
                styles.filterChip,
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
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? '#FFF' : colors.text.secondary,
                }}
              >
                {f === 'both'
                  ? t('table_toolbar.all')
                  : f === 'Debit'
                  ? t('table_toolbar.debit')
                  : t('table_toolbar.credit')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Transactions list */}
      <View
        style={[
          styles.listCard,
          {
            backgroundColor: colors.background.paper,
            borderColor: colors.border,
            borderTopWidth: 3,
            borderTopColor: activeColor,
          },
        ]}
      >
        {txLoading ? (
          <ActivityIndicator
            style={{ padding: 24 }}
            color={colors.primary.main}
          />
        ) : transactions.length === 0 ? (
          <Text style={[styles.emptyTx, { color: colors.text.secondary }]}>
            {t('transaction.empty')}
          </Text>
        ) : (
          transactions.map((tx, idx) => {
            const isDebit = tx.type === 'Debit';
            const env = envelopes.find((e) => e.id === tx.envelopeId);
            const envColor = env?.color || colors.primary.main;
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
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
                    <Text style={{ fontSize: 11, color: colors.text.secondary }}>
                      {tx.date ? fDate(tx.date) : ''} • {t(tx.status)}
                    </Text>
                  </View>
                }
                amount={
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '700',
                      color: isDebit ? colors.error.main : colors.success.main,
                    }}
                  >
                    {isDebit ? '−' : '+'} {fCurrency(tx.amount)}
                  </Text>
                }
              />
            );
          })
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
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
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  listCard: {
    marginHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  emptyTx: {
    padding: 24,
    textAlign: 'center',
    fontSize: 13,
  },
  envBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
  },
});
