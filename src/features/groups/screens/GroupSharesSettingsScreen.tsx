import React, { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { BaseFormModal } from 'src/shared/ui';
import { useUser } from 'src/features/profile/api/useProfileApi';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import { useListEnvelopesWithAmount } from 'src/features/envelopes/api/useEnvelopesApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import { useListDebts } from 'src/features/debts/api/useDebtsApi';
import { useListGoals } from 'src/features/goals/api/useGoalsApi';
import {
  revokeGroupShare,
  shareResourceWithGroup,
} from 'src/features/groups/api/groupsService';
import {
  useGroups,
  useGroupShares,
  useRevokeGroupShare,
  useShareResourceWithGroup,
} from 'src/features/groups/api/useGroupsApi';
import { GroupMemberDTO, GroupShareDTO, SharedResourceType } from 'src/types';
import { fCurrency, hexWithAlpha } from 'src/utils/format';

interface EditingItem {
  resourceType: SharedResourceType;
  resourceId: string;
  label: string;
  detailMode?: 'envelope' | 'card' | null;
}

interface RowActionsProps {
  shares: GroupShareDTO[];
  isPending: boolean;
  isCoveredByMaster?: boolean;
  showEnvelopeDetail?: boolean;
  onToggle: (checked: boolean) => void;
}

const ShareRowActions: React.FC<RowActionsProps> = ({
  shares,
  isPending,
  isCoveredByMaster = false,
  showEnvelopeDetail = false,
  onToggle,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  if (isCoveredByMaster) {
    return (
      <View style={styles.actionsRight}>
        <Text style={[styles.hintText, { color: colors.text.secondary }]}>
          {t('groups.share.included_by_all')}
        </Text>
        <Switch
          value
          disabled={isPending}
          onValueChange={onToggle}
          trackColor={{ false: colors.border, true: colors.primary.main }}
        />
      </View>
    );
  }

  const isShared = shares.length > 0;
  const isAll = shares.some((s) => s.shareWithAll);
  const specificNames = shares
    .filter((s) => !s.shareWithAll)
    .map((s) => s.targetUserName || s.targetUserEmail || '')
    .filter(Boolean);
  const summaryOnly =
    showEnvelopeDetail && isShared && shares[0].includeTransactions === false;

  const badgeText = isAll
    ? t('groups.share.all_members')
    : specificNames.length <= 1
    ? specificNames[0] || ''
    : `${specificNames[0]} +${specificNames.length - 1}`;

  return (
    <View style={styles.actionsRight}>
      {isShared && (
        <View
          style={[
            styles.statusBadge,
            {
              borderColor: isAll ? colors.primary.main : colors.info.main,
              backgroundColor: hexWithAlpha(
                isAll ? colors.primary.main : colors.info.main,
                0.1
              ),
            },
          ]}
        >
          <Text
            style={{
              fontSize: 10,
              fontWeight: '700',
              color: isAll ? colors.primary.main : colors.info.main,
            }}
            numberOfLines={1}
          >
            {badgeText}
            {summaryOnly ? ' • Resumo' : ''}
          </Text>
        </View>
      )}

      <Switch
        value={isShared}
        disabled={isPending}
        onValueChange={onToggle}
        trackColor={{ false: colors.border, true: colors.primary.main }}
      />
    </View>
  );
};

export const GroupSharesSettingsScreen: React.FC<{ route: any }> = ({
  route,
}) => {
  const { groupId = '' } = route?.params ?? {};
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();
  const { data: user } = useUser();
  const { month, year } = useSelectedMonthYearStore();

  const { data: groups = [] } = useGroups();
  const activeGroup = useMemo(
    () => groups.find((g) => g.id === groupId) ?? null,
    [groups, groupId]
  );

  const { data: sharesData } = useGroupShares(groupId, year, month);
  const myShares = useMemo(
    () => sharesData?.myShares ?? [],
    [sharesData?.myShares]
  );

  const { data: envelopes = [] } = useListEnvelopesWithAmount(year, month);
  const { data: cardsRes } = useListCreditCards();
  const cards = cardsRes?.data ?? [];
  const { data: debtsRes } = useListDebts();
  const { data: goalsRes } = useListGoals();

  const debts = debtsRes?.data ?? [];
  const goals = goalsRes?.data ?? [];

  const shareMutation = useShareResourceWithGroup();
  const revokeMutation = useRevokeGroupShare();

  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});
  const [editingItem, setEditingItem] = useState<EditingItem | null>(null);
  const [audienceMode, setAudienceMode] = useState<'all' | 'specific'>('all');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [includeTransactions, setIncludeTransactions] = useState(true);

  const otherAcceptedMembers: GroupMemberDTO[] = useMemo(
    () =>
      (activeGroup?.members ?? []).filter(
        (m) => m.status === 'accepted' && m.userId !== user?.id
      ),
    [activeGroup?.members, user?.id]
  );

  const getItemShares = (
    resourceType: SharedResourceType,
    resourceId: string
  ): GroupShareDTO[] =>
    myShares.filter(
      (s) => s.resourceType === resourceType && s.resourceId === resourceId
    );

  useEffect(() => {
    if (!editingItem) return;
    const direct = getItemShares(
      editingItem.resourceType,
      editingItem.resourceId
    );
    const shares =
      direct.length > 0
        ? direct
        : editingItem.resourceId !== userId
        ? getItemShares(editingItem.resourceType, userId)
        : [];
    if (shares.length === 0 || shares.some((s) => s.shareWithAll)) {
      setAudienceMode('all');
      setSelectedMemberIds([]);
    } else {
      setAudienceMode('specific');
      setSelectedMemberIds(
        shares
          .filter((s) => !s.shareWithAll && s.targetUserId)
          .map((s) => s.targetUserId as string)
      );
    }
    setIncludeTransactions(
      shares.length > 0 ? shares[0].includeTransactions !== false : true
    );
  }, [editingItem]);

  const withPending = async (key: string, fn: () => Promise<void>) => {
    if (pendingKeys[key]) return;
    setPendingKeys((prev) => ({ ...prev, [key]: true }));
    try {
      await fn();
    } finally {
      setPendingKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const getAllIdsForType = (resourceType: SharedResourceType): string[] => {
    if (resourceType === 'envelope') return envelopes.map((e) => e.id);
    if (resourceType === 'credit_card') return cards.map((c) => c.id);
    if (resourceType === 'debt') return debts.map((d) => d.id);
    if (resourceType === 'goal') return goals.map((g) => g.id);
    return [];
  };

  const splitMasterShare = async (
    resourceType: SharedResourceType,
    targetItemId: string,
    overrideForTarget?: {
      shareWithAll: boolean;
      targetUserIds?: string[];
      includeTransactions?: boolean;
    }
  ) => {
    const masterShares = getItemShares(resourceType, userId);
    const masterIsAll = masterShares.some((s) => s.shareWithAll);
    const masterTargetIds = masterShares
      .filter((s) => !s.shareWithAll && s.targetUserId)
      .map((s) => s.targetUserId as string);
    const masterIncludeTx =
      masterShares.length > 0
        ? masterShares[0].includeTransactions !== false
        : true;

    const otherIds = getAllIdsForType(resourceType).filter(
      (id) => id !== targetItemId
    );

    await Promise.all([
      ...masterShares.map((s) =>
        revokeGroupShare({ groupId, shareId: s.id })
      ),
      ...otherIds.map((id) =>
        shareResourceWithGroup({
          groupId,
          data: {
            resourceType,
            resourceId: id,
            shareWithAll: masterIsAll,
            targetUserIds: masterIsAll ? undefined : masterTargetIds,
            includeTransactions: masterIncludeTx,
          },
        })
      ),
      ...(overrideForTarget
        ? [
            shareResourceWithGroup({
              groupId,
              data: {
                resourceType,
                resourceId: targetItemId,
                shareWithAll: overrideForTarget.shareWithAll,
                targetUserIds: overrideForTarget.shareWithAll
                  ? undefined
                  : overrideForTarget.targetUserIds,
                includeTransactions: overrideForTarget.includeTransactions,
              },
            }),
          ]
        : []),
    ]);

    await queryClient.invalidateQueries({ queryKey: ['group-shares'] });
  };

  const handleQuickToggle = (
    resourceType: SharedResourceType,
    resourceId: string,
    checked: boolean
  ) => {
    const key = `${resourceType}:${resourceId}`;
    const isMaster = resourceId === userId;
    const isCoveredByMaster =
      !isMaster &&
      (resourceType === 'envelope' ||
        resourceType === 'credit_card' ||
        resourceType === 'debt' ||
        resourceType === 'goal') &&
      getItemShares(resourceType, userId).length > 0;

    withPending(key, async () => {
      if (!checked && isCoveredByMaster) {
        await splitMasterShare(resourceType, resourceId);
        return;
      }

      if (checked) {
        if (
          isMaster &&
          (resourceType === 'envelope' ||
            resourceType === 'credit_card' ||
            resourceType === 'debt' ||
            resourceType === 'goal')
        ) {
          const childShares = myShares.filter(
            (s) => s.resourceType === resourceType && s.resourceId !== userId
          );
          await Promise.all(
            childShares.map((s) =>
              revokeGroupShare({ groupId, shareId: s.id })
            )
          );
        }
        await shareMutation.mutateAsync({
          groupId,
          data: {
            resourceType,
            resourceId,
            shareWithAll: true,
            includeTransactions: true,
          },
        });
      } else {
        const shares = getItemShares(resourceType, resourceId);
        for (const s of shares) {
          await revokeMutation.mutateAsync({ groupId, shareId: s.id });
        }
      }
    });
  };

  const handleSaveModal = async () => {
    if (!editingItem) return;
    if (audienceMode === 'specific' && selectedMemberIds.length === 0) return;
    const key = `${editingItem.resourceType}:${editingItem.resourceId}`;
    const isChildUnderMaster =
      editingItem.resourceId !== userId &&
      (editingItem.resourceType === 'envelope' ||
        editingItem.resourceType === 'credit_card' ||
        editingItem.resourceType === 'debt' ||
        editingItem.resourceType === 'goal') &&
      getItemShares(editingItem.resourceType, userId).length > 0;

    await withPending(key, async () => {
      if (isChildUnderMaster) {
        await splitMasterShare(
          editingItem.resourceType,
          editingItem.resourceId,
          {
            shareWithAll: audienceMode === 'all',
            targetUserIds:
              audienceMode === 'all' ? undefined : selectedMemberIds,
            includeTransactions: editingItem.detailMode
              ? includeTransactions
              : true,
          }
        );
        return;
      }
      await shareMutation.mutateAsync({
        groupId,
        data: {
          resourceType: editingItem.resourceType,
          resourceId: editingItem.resourceId,
          shareWithAll: audienceMode === 'all',
          targetUserIds:
            audienceMode === 'all' ? undefined : selectedMemberIds,
          includeTransactions: editingItem.detailMode
            ? includeTransactions
            : true,
        },
      });
    });
    setEditingItem(null);
  };

  const userId = user?.id ?? '';
  const allEnvelopesShared = getItemShares('envelope', userId).length > 0;
  const allCardsShared = getItemShares('credit_card', userId).length > 0;
  const allDebtsShared = getItemShares('debt', userId).length > 0;
  const allGoalsShared = getItemShares('goal', userId).length > 0;

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background.default }}
        contentContainerStyle={styles.container}
      >
        {/* Budget */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() =>
            userId &&
            setEditingItem({
              resourceType: 'budget',
              resourceId: userId,
              label: t('groups.resource_types.budget'),
              detailMode: null,
            })
          }
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: hexWithAlpha(colors.primary.main, 0.14) },
                ]}
              >
                <MaterialIcons
                  name="dashboard"
                  size={20}
                  color={colors.primary.main}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text.primary }]}>
                  {t('groups.resource_types.budget')}
                </Text>
                <Text
                  style={[styles.rowSub, { color: colors.text.secondary }]}
                  numberOfLines={1}
                >
                  {t('groups.share.budget_desc')}
                </Text>
              </View>
            </View>
            <ShareRowActions
              shares={getItemShares('budget', userId)}
              isPending={Boolean(pendingKeys[`budget:${userId}`]) || !userId}
              onToggle={(c) => handleQuickToggle('budget', userId, c)}
            />
          </View>
        </TouchableOpacity>

        {/* Income */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() =>
            userId &&
            setEditingItem({
              resourceType: 'income',
              resourceId: userId,
              label: t('groups.resource_types.income'),
              detailMode: null,
            })
          }
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: hexWithAlpha(colors.success.main, 0.14) },
                ]}
              >
                <MaterialIcons
                  name="payments"
                  size={20}
                  color={colors.success.main}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text.primary }]}>
                  {t('groups.resource_types.income')}
                </Text>
                <Text
                  style={[styles.rowSub, { color: colors.text.secondary }]}
                  numberOfLines={1}
                >
                  {t('groups.share.income_desc')}
                </Text>
              </View>
            </View>
            <ShareRowActions
              shares={getItemShares('income', userId)}
              isPending={Boolean(pendingKeys[`income:${userId}`]) || !userId}
              onToggle={(c) => handleQuickToggle('income', userId, c)}
            />
          </View>
        </TouchableOpacity>

        {/* Envelopes */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              userId &&
              setEditingItem({
                resourceType: 'envelope',
                resourceId: userId,
                label: t('groups.share.all_envelopes'),
                detailMode: 'envelope',
              })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: hexWithAlpha(colors.info.main, 0.14) },
                ]}
              >
                <MaterialIcons
                  name="account-balance-wallet"
                  size={20}
                  color={colors.info.main}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text.primary }]}>
                  {t('nav.envelopes')}
                </Text>
                <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                  {t('groups.share.all_envelopes')}
                </Text>
              </View>
            </View>
            <ShareRowActions
              shares={getItemShares('envelope', userId)}
              isPending={Boolean(pendingKeys[`envelope:${userId}`]) || !userId}
              showEnvelopeDetail
              onToggle={(c) => handleQuickToggle('envelope', userId, c)}
            />
          </TouchableOpacity>

          {envelopes.map((env) => (
            <TouchableOpacity
              key={env.id}
              activeOpacity={0.75}
              onPress={() =>
                setEditingItem({
                  resourceType: 'envelope',
                  resourceId: env.id,
                  label: t(env.name),
                  detailMode: 'envelope',
                })
              }
              style={[
                styles.subRow,
                {
                  borderTopColor: colors.divider,
                },
              ]}
            >
              <View style={styles.rowLeft}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: env.color || colors.primary.main },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.subTitle, { color: colors.text.primary }]}
                    numberOfLines={1}
                  >
                    {t(env.name)}
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                    {fCurrency(env.amount ?? 0)}
                  </Text>
                </View>
              </View>
              <ShareRowActions
                shares={getItemShares('envelope', env.id)}
                isPending={Boolean(pendingKeys[`envelope:${env.id}`])}
                isCoveredByMaster={allEnvelopesShared}
                showEnvelopeDetail
                onToggle={(c) => handleQuickToggle('envelope', env.id, c)}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Cards */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              userId &&
              setEditingItem({
                resourceType: 'credit_card',
                resourceId: userId,
                label: t('groups.share.all_cards'),
                detailMode: 'card',
              })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: hexWithAlpha(colors.secondary.main, 0.14) },
                ]}
              >
                <MaterialIcons
                  name="credit-card"
                  size={20}
                  color={colors.secondary.main}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text.primary }]}>
                  {t('nav.cards')}
                </Text>
                <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                  {t('groups.share.all_cards')}
                </Text>
              </View>
            </View>
            <ShareRowActions
              shares={getItemShares('credit_card', userId)}
              isPending={Boolean(pendingKeys[`credit_card:${userId}`]) || !userId}
              showEnvelopeDetail
              onToggle={(c) => handleQuickToggle('credit_card', userId, c)}
            />
          </TouchableOpacity>

          {cards.map((card) => (
            <TouchableOpacity
              key={card.id}
              activeOpacity={0.75}
              onPress={() =>
                setEditingItem({
                  resourceType: 'credit_card',
                  resourceId: card.id,
                  label: card.name,
                  detailMode: 'card',
                })
              }
              style={[
                styles.subRow,
                { borderTopColor: colors.divider },
              ]}
            >
              <View style={styles.rowLeft}>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: card.color || colors.primary.main },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.subTitle, { color: colors.text.primary }]}
                    numberOfLines={1}
                  >
                    {card.name}
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                    {card.flag}
                  </Text>
                </View>
              </View>
              <ShareRowActions
                shares={getItemShares('credit_card', card.id)}
                isPending={Boolean(pendingKeys[`credit_card:${card.id}`])}
                isCoveredByMaster={allCardsShared}
                showEnvelopeDetail
                onToggle={(c) => handleQuickToggle('credit_card', card.id, c)}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Debts */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              userId &&
              setEditingItem({
                resourceType: 'debt',
                resourceId: userId,
                label: t('groups.share.all_debts'),
                detailMode: null,
              })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: hexWithAlpha(colors.error.main, 0.14) },
                ]}
              >
                <MaterialIcons
                  name="account-balance"
                  size={20}
                  color={colors.error.main}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text.primary }]}>
                  {t('nav.debts')}
                </Text>
                <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                  {t('groups.share.all_debts')}
                </Text>
              </View>
            </View>
            <ShareRowActions
              shares={getItemShares('debt', userId)}
              isPending={Boolean(pendingKeys[`debt:${userId}`]) || !userId}
              onToggle={(c) => handleQuickToggle('debt', userId, c)}
            />
          </TouchableOpacity>

          {debts.map((debt) => (
            <TouchableOpacity
              key={debt.id}
              activeOpacity={0.75}
              onPress={() =>
                setEditingItem({
                  resourceType: 'debt',
                  resourceId: debt.id,
                  label: debt.description,
                  detailMode: null,
                })
              }
              style={[
                styles.subRow,
                {
                  borderTopColor: colors.divider,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.subTitle, { color: colors.text.primary }]}
                  numberOfLines={1}
                >
                  {debt.description}
                </Text>
                <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                  {fCurrency(debt.amount)} • {debt.installmentsPaid}/
                  {debt.installmentsTotal}
                </Text>
              </View>
              <ShareRowActions
                shares={getItemShares('debt', debt.id)}
                isPending={Boolean(pendingKeys[`debt:${debt.id}`])}
                isCoveredByMaster={allDebtsShared}
                onToggle={(c) => handleQuickToggle('debt', debt.id, c)}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Goals */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              userId &&
              setEditingItem({
                resourceType: 'goal',
                resourceId: userId,
                label: t('groups.share.all_goals'),
                detailMode: null,
              })
            }
            style={styles.row}
          >
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: hexWithAlpha(colors.warning.main, 0.14) },
                ]}
              >
                <MaterialIcons
                  name="savings"
                  size={20}
                  color={colors.warning.dark}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text.primary }]}>
                  {t('nav.goals')}
                </Text>
                <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                  {t('groups.share.all_goals')}
                </Text>
              </View>
            </View>
            <ShareRowActions
              shares={getItemShares('goal', userId)}
              isPending={Boolean(pendingKeys[`goal:${userId}`]) || !userId}
              onToggle={(c) => handleQuickToggle('goal', userId, c)}
            />
          </TouchableOpacity>

          {goals.map((goal) => (
            <TouchableOpacity
              key={goal.id}
              activeOpacity={0.75}
              onPress={() =>
                setEditingItem({
                  resourceType: 'goal',
                  resourceId: goal.id,
                  label: goal.description,
                  detailMode: null,
                })
              }
              style={[
                styles.subRow,
                {
                  borderTopColor: colors.divider,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.subTitle, { color: colors.text.primary }]}
                  numberOfLines={1}
                >
                  {goal.description}
                </Text>
                <Text style={[styles.rowSub, { color: colors.text.secondary }]}>
                  {fCurrency(goal.amount)} / {fCurrency(goal.amountTotal)}
                </Text>
              </View>
              <ShareRowActions
                shares={getItemShares('goal', goal.id)}
                isPending={Boolean(pendingKeys[`goal:${goal.id}`])}
                isCoveredByMaster={allGoalsShared}
                onToggle={(c) => handleQuickToggle('goal', goal.id, c)}
              />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <BaseFormModal
        visible={Boolean(editingItem)}
        title={editingItem?.label ?? ''}
        onClose={() => setEditingItem(null)}
        onSubmit={handleSaveModal}
        submitLabel={t('common.save')}
        disabled={audienceMode === 'specific' && selectedMemberIds.length === 0}
      >
        <View style={{ gap: 16 }}>
          <View style={{ gap: 8 }}>
            <Text style={[styles.modalLabel, { color: colors.text.secondary }]}>
              {t('groups.share.who_can_view')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => setAudienceMode('all')}
                style={[
                  styles.optionBtn,
                  {
                    backgroundColor:
                      audienceMode === 'all'
                        ? colors.primary.main
                        : colors.background.neutral,
                    borderColor:
                      audienceMode === 'all'
                        ? colors.primary.main
                        : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color:
                      audienceMode === 'all'
                        ? colors.primary.contrastText
                        : colors.text.primary,
                  }}
                >
                  {t('groups.share.all_members')}
                </Text>
              </TouchableOpacity>

              {otherAcceptedMembers.length > 0 && (
                <TouchableOpacity
                  onPress={() => setAudienceMode('specific')}
                  style={[
                    styles.optionBtn,
                    {
                      backgroundColor:
                        audienceMode === 'specific'
                          ? colors.primary.main
                          : colors.background.neutral,
                      borderColor:
                        audienceMode === 'specific'
                          ? colors.primary.main
                          : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color:
                        audienceMode === 'specific'
                          ? colors.primary.contrastText
                          : colors.text.primary,
                    }}
                  >
                    {t('groups.share.specific_members')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {audienceMode === 'specific' && (
              <View style={{ gap: 6, marginTop: 4 }}>
                {otherAcceptedMembers.map((member) => {
                  const selected = selectedMemberIds.includes(member.userId);
                  return (
                    <TouchableOpacity
                      key={member.userId}
                      onPress={() =>
                        setSelectedMemberIds((prev) =>
                          prev.includes(member.userId)
                            ? prev.filter((id) => id !== member.userId)
                            : [...prev, member.userId]
                        )
                      }
                      style={[
                        styles.memberRow,
                        {
                          borderColor: selected
                            ? colors.primary.main
                            : colors.border,
                          backgroundColor: selected
                            ? hexWithAlpha(colors.primary.main, 0.1)
                            : colors.background.neutral,
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={
                          selected ? 'check-box' : 'check-box-outline-blank'
                        }
                        size={20}
                        color={
                          selected ? colors.primary.main : colors.text.secondary
                        }
                      />
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '600',
                          color: colors.text.primary,
                        }}
                      >
                        {member.name || member.email}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {editingItem?.detailMode && (
            <View style={{ gap: 8 }}>
              <Text
                style={[styles.modalLabel, { color: colors.text.secondary }]}
              >
                {editingItem.detailMode === 'card'
                  ? t('groups.share.card_detail_label')
                  : t('groups.share.envelope_detail_label')}
              </Text>
              <TouchableOpacity
                onPress={() => setIncludeTransactions(true)}
                style={[
                  styles.memberRow,
                  {
                    borderColor: includeTransactions
                      ? colors.primary.main
                      : colors.border,
                    backgroundColor: includeTransactions
                      ? hexWithAlpha(colors.primary.main, 0.1)
                      : colors.background.neutral,
                  },
                ]}
              >
                <MaterialIcons
                  name={
                    includeTransactions
                      ? 'radio-button-checked'
                      : 'radio-button-unchecked'
                  }
                  size={20}
                  color={
                    includeTransactions
                      ? colors.primary.main
                      : colors.text.secondary
                  }
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: colors.text.primary,
                    flex: 1,
                  }}
                >
                  {editingItem.detailMode === 'card'
                    ? t('groups.share.card_full')
                    : t('groups.share.envelope_full')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIncludeTransactions(false)}
                style={[
                  styles.memberRow,
                  {
                    borderColor: !includeTransactions
                      ? colors.primary.main
                      : colors.border,
                    backgroundColor: !includeTransactions
                      ? hexWithAlpha(colors.primary.main, 0.1)
                      : colors.background.neutral,
                  },
                ]}
              >
                <MaterialIcons
                  name={
                    !includeTransactions
                      ? 'radio-button-checked'
                      : 'radio-button-unchecked'
                  }
                  size={20}
                  color={
                    !includeTransactions
                      ? colors.primary.main
                      : colors.text.secondary
                  }
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: colors.text.primary,
                    flex: 1,
                  }}
                >
                  {editingItem.detailMode === 'card'
                    ? t('groups.share.card_summary_only')
                    : t('groups.share.envelope_summary_only')}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </BaseFormModal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  subTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  actionsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hintText: {
    fontSize: 11,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: 110,
  },
  editIconBtn: {
    padding: 4,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  optionBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
