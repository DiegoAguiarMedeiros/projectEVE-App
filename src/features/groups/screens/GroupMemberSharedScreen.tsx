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
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { ChipTabs, ItemRow } from 'src/shared/ui';
import { RealEnvelopeCard } from 'src/features/envelopes/components/molecules/RealEnvelopeCard';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import {
  useGroups,
  useGroupShares,
} from 'src/features/groups/api/useGroupsApi';
import {
  Debts,
  Goals,
  SharedAllDebtsDataDTO,
  SharedAllEnvelopesDataDTO,
  SharedAllGoalsDataDTO,
  SharedBudgetDataDTO,
  SharedEnvelopeDataDTO,
  SharedGoalDataDTO,
  SharedIncomeDataDTO,
} from 'src/types';
import {
  fCurrency,
  fDate,
  formatGoalDeadline,
  getEffectivePaidInstallments,
  hexWithAlpha,
  translateTransactionDescription,
} from 'src/utils/format';

const CARD_GAP = 14;

export const GroupMemberSharedScreen: React.FC<{ route: any }> = ({ route }) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { month, year } = useSelectedMonthYearStore();

  const groupId: string = route?.params?.groupId ?? '';
  const memberUserId: string = route?.params?.memberUserId ?? '';

  const { data: groups = [] } = useGroups();
  const { data: sharesData, isLoading } = useGroupShares(groupId, year, month);

  const [activeTab, setActiveTab] = useState(0);
  const [hasAutoSelected, setHasAutoSelected] = useState(false);
  const [activeEnvIdx, setActiveEnvIdx] = useState(0);
  const [txFilter, setTxFilter] = useState<'both' | 'Debit' | 'Credit'>('both');

  const group = useMemo(
    () => groups.find((g) => g.id === groupId),
    [groups, groupId]
  );

  const member = useMemo(
    () => group?.members.find((m) => m.userId === memberUserId),
    [group, memberUserId]
  );

  const memberShares = useMemo(
    () =>
      (sharesData?.sharedWithMe ?? []).filter(
        (s) => s.ownerUserId === memberUserId
      ),
    [sharesData?.sharedWithMe, memberUserId]
  );

  const sharedBudget = useMemo<SharedBudgetDataDTO | null>(() => {
    const found = memberShares.find((s) => s.resourceType === 'budget');
    return found ? (found.data as SharedBudgetDataDTO) : null;
  }, [memberShares]);

  const sharedEnvelopes = useMemo<SharedEnvelopeDataDTO[]>(() => {
    const envShares = memberShares.filter((s) => s.resourceType === 'envelope');
    const map = new Map<string, SharedEnvelopeDataDTO>();
    for (const s of envShares) {
      const data = s.data as SharedAllEnvelopesDataDTO | SharedEnvelopeDataDTO;
      if ('all' in data && data.all) {
        for (const env of data.envelopes) map.set(env.id, env);
      } else {
        const single = data as SharedEnvelopeDataDTO;
        map.set(single.id, single);
      }
    }
    return Array.from(map.values());
  }, [memberShares]);

  const sharedDebts = useMemo<Debts[] | null>(() => {
    const debtShares = memberShares.filter((s) => s.resourceType === 'debt');
    if (debtShares.length === 0) return null;
    const map = new Map<string, Debts>();
    for (const s of debtShares) {
      const data = s.data as SharedAllDebtsDataDTO | Debts;
      if ('all' in data && data.all) {
        for (const d of data.debts) map.set(d.id, d);
      } else {
        const single = data as Debts;
        map.set(single.id, single);
      }
    }
    return Array.from(map.values());
  }, [memberShares]);

  const sharedGoalsInfo = useMemo<{
    goals: Goals[];
    cumulativeTotal: number;
  } | null>(() => {
    const goalShares = memberShares.filter((s) => s.resourceType === 'goal');
    if (goalShares.length === 0) return null;
    const map = new Map<string, Goals>();
    let cumulativeTotal = 0;
    for (const s of goalShares) {
      const data = s.data as SharedAllGoalsDataDTO | SharedGoalDataDTO;
      if ('all' in data && data.all) {
        cumulativeTotal = data.cumulativeTotal ?? 0;
        for (const g of data.goals) map.set(g.id, g);
      } else {
        const single = data as SharedGoalDataDTO;
        cumulativeTotal = single.cumulativeTotal ?? cumulativeTotal;
        map.set(single.id, single);
      }
    }
    return { goals: Array.from(map.values()), cumulativeTotal };
  }, [memberShares]);

  const sharedIncome = useMemo<SharedIncomeDataDTO | null>(() => {
    const found = memberShares.find((s) => s.resourceType === 'income');
    return found ? (found.data as SharedIncomeDataDTO) : null;
  }, [memberShares]);

  useEffect(() => {
    if (hasAutoSelected || memberShares.length === 0) return;
    if (sharedBudget) setActiveTab(0);
    else if (sharedEnvelopes.length > 0) setActiveTab(1);
    else if (sharedDebts !== null) setActiveTab(2);
    else if (sharedGoalsInfo !== null) setActiveTab(3);
    else if (sharedIncome) setActiveTab(4);
    setHasAutoSelected(true);
  }, [
    hasAutoSelected,
    memberShares.length,
    sharedBudget,
    sharedEnvelopes.length,
    sharedDebts,
    sharedGoalsInfo,
    sharedIncome,
  ]);

  const menuTabs = [
    { label: t('nav.budget'), index: 0, icon: 'pie-chart' as const },
    { label: t('nav.envelopes'), index: 1, icon: 'mail' as const },
    { label: t('nav.debts'), index: 2, icon: 'account-balance' as const },
    { label: t('nav.goals'), index: 3, icon: 'savings' as const },
    { label: t('nav.incomes'), index: 4, icon: 'trending-up' as const },
  ];

  const activeEnvelope = sharedEnvelopes[activeEnvIdx] ?? null;
  const filteredEnvTxs = useMemo(() => {
    const list = activeEnvelope?.transactions ?? [];
    if (txFilter === 'both') return list;
    return list.filter((tx) => tx.type === txFilter);
  }, [activeEnvelope, txFilter]);

  const renderNotShared = () => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.background.paper, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.emptyText, { color: colors.text.secondary }]}>
        {t('groups.share.section_not_shared')}
      </Text>
    </View>
  );

  const cardWidth = Math.min(windowWidth * 0.72, 270);
  const snapInterval = cardWidth + CARD_GAP;
  const sidePadding = (windowWidth - cardWidth) / 2;
  const envelopeCarouselRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (sharedEnvelopes.length > 0 && activeEnvIdx >= sharedEnvelopes.length) {
      setActiveEnvIdx(0);
      envelopeCarouselRef.current?.scrollTo({ x: 0, animated: false });
    }
  }, [sharedEnvelopes.length, activeEnvIdx]);

  const handleEnvelopeMomentumEnd = (
    e: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    if (sharedEnvelopes.length === 0) return;
    const offsetX = e.nativeEvent.contentOffset.x;
    const nextIndex = Math.min(
      Math.max(Math.round(offsetX / snapInterval), 0),
      sharedEnvelopes.length - 1
    );
    if (nextIndex !== activeEnvIdx) {
      setActiveEnvIdx(nextIndex);
    }
  };

  const handleSelectEnvelope = (idx: number) => {
    setActiveEnvIdx(idx);
    envelopeCarouselRef.current?.scrollTo({
      x: idx * snapInterval,
      animated: true,
    });
  };

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background.default }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
              marginBottom: 10,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 16,
              fontWeight: '800',
              color: colors.text.primary,
            }}
          >
            {member?.name || ''}
          </Text>
          <Text
            style={{ fontSize: 12, color: colors.text.secondary, marginTop: 2 }}
          >
            {member?.email || ''}
            {group?.name ? ` • ${group.name}` : ''}
          </Text>
        </View>

        <ChipTabs
          tabs={menuTabs}
          activeIndex={activeTab}
          onChange={setActiveTab}
          testIDPrefix="member-shared-tab"
        />

        {isLoading ? (
          <ActivityIndicator
            size="large"
            color={colors.primary.main}
            style={{ paddingVertical: 32 }}
          />
        ) : (
          <>
            {/* Tab 0: Orçamento */}
            {activeTab === 0 &&
              (sharedBudget ? (
                <View style={{ gap: 12 }}>
                  <View style={styles.overviewGrid}>
                    {sharedBudget.monthOverview.map((card, i) => (
                      <View
                        key={i}
                        style={[
                          styles.overviewCard,
                          {
                            backgroundColor: colors.background.paper,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{ fontSize: 12, color: colors.text.secondary }}
                        >
                          {t(card.title)}
                        </Text>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: '800',
                            color: colors.text.primary,
                            marginTop: 4,
                          }}
                        >
                          {fCurrency(card.total)}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.background.paper,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.sectionTitle, { color: colors.text.primary }]}
                    >
                      {t('overview.upcoming_payments.title')}
                    </Text>
                    {sharedBudget.upcomingPending.length === 0 ? (
                      <Text
                        style={[
                          styles.emptyText,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('overview.upcoming_payments.empty')}
                      </Text>
                    ) : (
                      sharedBudget.upcomingPending.map((tx, idx) => (
                        <ItemRow
                          key={tx.id}
                          hideDivider={
                            idx === sharedBudget.upcomingPending.length - 1
                          }
                          avatarBg={colors.warning.lighter}
                          avatarIcon="schedule"
                          avatarIconColor={colors.warning.dark}
                          title={translateTransactionDescription(
                            t,
                            tx.description,
                            tx.isTranslatable
                          )}
                          subtitle={
                            <Text
                              style={{
                                fontSize: 11,
                                color: colors.text.secondary,
                              }}
                            >
                              {tx.date ? fDate(tx.date) : ''}
                            </Text>
                          }
                          amount={
                            <Text
                              style={{
                                fontSize: 14,
                                fontWeight: '700',
                                color: colors.error.main,
                              }}
                            >
                              {fCurrency(tx.amount)}
                            </Text>
                          }
                        />
                      ))
                    )}
                  </View>
                </View>
              ) : (
                renderNotShared()
              ))}

            {/* Tab 1: Envelopes */}
            {activeTab === 1 &&
              (sharedEnvelopes.length > 0 ? (
                <View style={{ gap: 12 }}>
                  <ScrollView
                    ref={envelopeCarouselRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    decelerationRate="fast"
                    snapToInterval={snapInterval}
                    snapToAlignment="start"
                    disableIntervalMomentum
                    onMomentumScrollEnd={handleEnvelopeMomentumEnd}
                    style={{ marginHorizontal: -16 }}
                    contentContainerStyle={{
                      paddingHorizontal: sidePadding,
                      paddingTop: 10,
                      paddingBottom: 14,
                    }}
                  >
                    {sharedEnvelopes.map((env, idx) => (
                      <TouchableOpacity
                        key={env.id}
                        activeOpacity={0.9}
                        onPress={() => handleSelectEnvelope(idx)}
                        style={{
                          width: cardWidth,
                          marginRight:
                            idx < sharedEnvelopes.length - 1 ? CARD_GAP : 0,
                        }}
                      >
                        <RealEnvelopeCard
                          envelope={env}
                          activeCard={idx === activeEnvIdx}
                          fullWidth
                        />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {activeEnvelope?.includeTransactions === false ? (
                    <View
                      style={[
                        styles.card,
                        {
                          backgroundColor: colors.background.paper,
                          borderColor: colors.border,
                          borderTopWidth: 3,
                          borderTopColor:
                            activeEnvelope?.color || colors.primary.main,
                          gap: 12,
                        },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <View
                          style={{
                            flex: 1,
                            padding: 12,
                            borderRadius: 10,
                            backgroundColor: colors.background.neutral,
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {t('groups.share.envelope_total_in')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '800',
                              color: colors.success.main,
                              marginTop: 4,
                            }}
                          >
                            + {fCurrency(activeEnvelope.totalIn ?? 0)}
                          </Text>
                        </View>
                        <View
                          style={{
                            flex: 1,
                            padding: 12,
                            borderRadius: 10,
                            backgroundColor: colors.background.neutral,
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {t('groups.share.envelope_total_out')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '800',
                              color: colors.error.main,
                              marginTop: 4,
                            }}
                          >
                            − {fCurrency(activeEnvelope.totalOut ?? 0)}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.emptyText,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('groups.share.envelope_summary_notice')}
                      </Text>
                    </View>
                  ) : (
                    <>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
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
                                ? activeEnvelope?.color || colors.primary.main
                                : colors.background.paper,
                              borderColor: active
                                ? activeEnvelope?.color || colors.primary.main
                                : colors.border,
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

                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.background.paper,
                        borderColor: colors.border,
                        borderTopWidth: 3,
                        borderTopColor:
                          activeEnvelope?.color || colors.primary.main,
                      },
                    ]}
                  >
                    {filteredEnvTxs.length === 0 ? (
                      <Text
                        style={[
                          styles.emptyText,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('transaction.empty')}
                      </Text>
                    ) : (
                      filteredEnvTxs.map((tx, idx) => {
                        const isDebit = tx.type === 'Debit';
                        return (
                          <ItemRow
                            key={tx.id}
                            hideDivider={idx === filteredEnvTxs.length - 1}
                            avatarBg={
                              isDebit
                                ? colors.error.lighter
                                : colors.success.lighter
                            }
                            avatarIcon={
                              isDebit ? 'arrow-upward' : 'arrow-downward'
                            }
                            avatarIconColor={
                              isDebit ? colors.error.main : colors.success.main
                            }
                            title={translateTransactionDescription(
                              t,
                              tx.description,
                              tx.isTranslatable
                            )}
                            subtitle={
                              <Text
                                style={{
                                  fontSize: 11,
                                  color: colors.text.secondary,
                                }}
                              >
                                {tx.date ? fDate(tx.date) : ''} • {t(tx.status)}
                              </Text>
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
                                {isDebit ? '−' : '+'} {fCurrency(tx.amount)}
                              </Text>
                            }
                          />
                        );
                      })
                    )}
                  </View>
                    </>
                  )}
                </View>
              ) : (
                renderNotShared()
              ))}

            {/* Tab 2: Dívidas */}
            {activeTab === 2 &&
              (sharedDebts !== null ? (
                (() => {
                  const totalDebt = sharedDebts.reduce(
                    (s, d) => s + Number(d.amount) * Number(d.installmentsTotal),
                    0
                  );
                  const totalPaid = sharedDebts.reduce(
                    (s, d) =>
                      s +
                      Number(d.amount) *
                        getEffectivePaidInstallments(
                          Number(d.installmentsPaid),
                          Number(d.installmentsTotal),
                          month,
                          year
                        ),
                    0
                  );
                  const totalRemaining = Math.max(0, totalDebt - totalPaid);

                  return (
                    <View style={{ gap: 10 }}>
                      <View
                        style={[
                          styles.summaryBox,
                          {
                            backgroundColor: colors.background.paper,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{ fontSize: 12, color: colors.text.secondary }}
                        >
                          {t('debts_page.summary.total')}
                        </Text>
                        <Text
                          style={{
                            fontSize: 18,
                            fontWeight: '800',
                            color: colors.text.primary,
                          }}
                        >
                          {fCurrency(totalDebt)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <View
                          style={[
                            styles.summaryHalf,
                            {
                              backgroundColor: hexWithAlpha(
                                colors.success.main,
                                0.12
                              ),
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {t('debts_page.summary.paid')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '800',
                              color: colors.success.main,
                            }}
                          >
                            {fCurrency(totalPaid)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.summaryHalf,
                            {
                              backgroundColor: hexWithAlpha(
                                colors.error.main,
                                0.12
                              ),
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {t('debts_page.summary.remaining')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '800',
                              color: colors.error.main,
                            }}
                          >
                            {fCurrency(totalRemaining)}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.card,
                          {
                            backgroundColor: colors.background.paper,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        {sharedDebts.length === 0 ? (
                          <Text
                            style={[
                              styles.emptyText,
                              { color: colors.text.secondary },
                            ]}
                          >
                            {t('debts_page.table.empty')}
                          </Text>
                        ) : (
                          sharedDebts.map((debt, idx) => (
                            <ItemRow
                              key={debt.id}
                              hideDivider={idx === sharedDebts.length - 1}
                              avatarBg={colors.error.lighter}
                              avatarIcon="account-balance"
                              avatarIconColor={colors.error.main}
                              title={debt.description}
                              subtitle={
                                <Text
                                  style={{
                                    fontSize: 11,
                                    color: colors.text.secondary,
                                  }}
                                >
                                  {getEffectivePaidInstallments(
                                    Number(debt.installmentsPaid),
                                    Number(debt.installmentsTotal),
                                    month,
                                    year
                                  )}
                                  /{debt.installmentsTotal} •{' '}
                                  {t('settings.debt.payment_day')}:{' '}
                                  {debt.paymentDay}
                                </Text>
                              }
                              amount={
                                <Text
                                  style={{
                                    fontSize: 14,
                                    fontWeight: '700',
                                    color: colors.error.main,
                                  }}
                                >
                                  {fCurrency(debt.amount)}
                                </Text>
                              }
                            />
                          ))
                        )}
                      </View>
                    </View>
                  );
                })()
              ) : (
                renderNotShared()
              ))}

            {/* Tab 3: Metas */}
            {activeTab === 3 &&
              (sharedGoalsInfo !== null ? (
                (() => {
                  const allGoals = sharedGoalsInfo.goals;
                  const cumulativeTotal = sharedGoalsInfo.cumulativeTotal;
                  const totalTarget = allGoals.reduce(
                    (s, g) => s + Number(g.amountTotal),
                    0
                  );
                  const totalSaved = allGoals.reduce(
                    (s, g) =>
                      s + cumulativeTotal * (Number(g.percentage) / 100),
                    0
                  );
                  const remaining = Math.max(0, totalTarget - totalSaved);

                  return (
                    <View style={{ gap: 10 }}>
                      <View
                        style={[
                          styles.summaryBox,
                          {
                            backgroundColor: colors.background.paper,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={{ fontSize: 12, color: colors.text.secondary }}
                        >
                          {t('goals_page.summary.envelope_balance')}
                        </Text>
                        <Text
                          style={{
                            fontSize: 18,
                            fontWeight: '800',
                            color: colors.text.primary,
                          }}
                        >
                          {fCurrency(cumulativeTotal)}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <View
                          style={[
                            styles.summaryHalf,
                            {
                              backgroundColor: hexWithAlpha(
                                colors.primary.main,
                                0.12
                              ),
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {t('goals_page.summary.total_goals')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '800',
                              color: colors.primary.main,
                            }}
                          >
                            {fCurrency(totalTarget)}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.summaryHalf,
                            {
                              backgroundColor: hexWithAlpha(
                                colors.warning.main,
                                0.12
                              ),
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.text.secondary,
                            }}
                          >
                            {t('goals_page.summary.remaining')}
                          </Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '800',
                              color: colors.warning.dark,
                            }}
                          >
                            {fCurrency(remaining)}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.card,
                          {
                            backgroundColor: colors.background.paper,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        {allGoals.length === 0 ? (
                          <Text
                            style={[
                              styles.emptyText,
                              { color: colors.text.secondary },
                            ]}
                          >
                            {t('goals_page.table.empty')}
                          </Text>
                        ) : (
                          allGoals.map((goal, idx) => {
                            const saved =
                              cumulativeTotal * (Number(goal.percentage) / 100);
                            return (
                              <ItemRow
                                key={goal.id}
                                hideDivider={idx === allGoals.length - 1}
                                avatarBg={colors.primary.lighter}
                                avatarIcon="savings"
                                avatarIconColor={colors.primary.main}
                                title={goal.description}
                                subtitle={
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      color: colors.text.secondary,
                                    }}
                                  >
                                    {fCurrency(saved)} /{' '}
                                    {fCurrency(goal.amountTotal)} •{' '}
                                    {formatGoalDeadline(
                                      t,
                                      goal.deadline,
                                      goal.monthYear
                                    )}
                                  </Text>
                                }
                                amount={
                                  <Text
                                    style={{
                                      fontSize: 14,
                                      fontWeight: '700',
                                      color: colors.primary.main,
                                    }}
                                  >
                                    {fCurrency(goal.amountTotal)}
                                  </Text>
                                }
                              />
                            );
                          })
                        )}
                      </View>
                    </View>
                  );
                })()
              ) : (
                renderNotShared()
              ))}

            {/* Tab 4: Minha Renda */}
            {activeTab === 4 &&
              (sharedIncome ? (
                <View style={{ gap: 10 }}>
                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.background.paper,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{ fontSize: 12, color: colors.text.secondary }}
                    >
                      {t('income.table.total')}
                    </Text>
                    <Text
                      style={{
                        fontSize: 20,
                        fontWeight: '800',
                        color: colors.success.main,
                        marginTop: 2,
                      }}
                    >
                      {fCurrency(sharedIncome.total)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.background.paper,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    {sharedIncome.items.length === 0 ? (
                      <Text
                        style={[
                          styles.emptyText,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('income.table.empty')}
                      </Text>
                    ) : (
                      sharedIncome.items.map((item, idx) => (
                        <ItemRow
                          key={item.id}
                          hideDivider={idx === sharedIncome.items.length - 1}
                          avatarBg={colors.success.lighter}
                          avatarIcon="arrow-downward"
                          avatarIconColor={colors.success.main}
                          title={item.description}
                          subtitle={
                            <Text
                              style={{
                                fontSize: 11,
                                color: colors.text.secondary,
                              }}
                            >
                              {fDate(
                                `${item.year}-${String(item.month).padStart(
                                  2,
                                  '0'
                                )}-${String(item.day).padStart(2, '0')}`
                              )}{' '}
                              •{' '}
                              {item.isSplitted
                                ? t('income.table.all')
                                : (() => {
                                    const env = sharedIncome.envelopes.find(
                                      (e) => e.id === item.envelopeId
                                    );
                                    return env?.name
                                      ? t(env.name)
                                      : t('income.table.one');
                                  })()}
                            </Text>
                          }
                          amount={
                            <Text
                              style={{
                                fontSize: 14,
                                fontWeight: '700',
                                color: colors.success.main,
                              }}
                            >
                              + {fCurrency(item.totalIncomeProcessed)}
                            </Text>
                          }
                        />
                      ))
                    )}
                  </View>
                </View>
              ) : (
                renderNotShared()
              ))}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 8,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  overviewCard: {
    width: '48%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  summaryBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  summaryHalf: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 24,
    fontSize: 13,
  },
});
