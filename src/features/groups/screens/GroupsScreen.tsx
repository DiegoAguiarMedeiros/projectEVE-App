import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { AppButton, ChipTabs, FloatingAddButton, ItemRow } from 'src/shared/ui';
import { useUser } from 'src/features/profile/api/useProfileApi';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import {
  useGroupInvitations,
  useGroups,
  useGroupShares,
  useGroupTransfers,
  useRemoveGroupMember,
  useRespondGroupInvitation,
  useRevokeGroupShare,
} from 'src/features/groups/api/useGroupsApi';
import { CreateGroupModal } from 'src/features/groups/components/CreateGroupModal';
import { InviteMemberModal } from 'src/features/groups/components/InviteMemberModal';
import { GroupTransferModal } from 'src/features/groups/components/GroupTransferModal';
import { ShareWithGroupModal } from 'src/features/groups/components/ShareWithGroupModal';
import { SharedEnvelopeTransactionsModal } from 'src/features/groups/components/SharedEnvelopeTransactionsModal';
import {
  Debts,
  GroupDTO,
  HydratedGroupShareDTO,
  SharedEnvelopeDataDTO,
  SharedFixedExpenseDataDTO,
  SharedGoalDataDTO,
  SharedResourceType,
  SharedTransactionDataDTO,
} from 'src/types';
import {
  fCurrency,
  fDate,
  formatGoalDeadline,
  hexWithAlpha,
  translateTransactionDescription,
} from 'src/utils/format';

const RESOURCE_FILTERS: Array<'all' | SharedResourceType> = [
  'all',
  'envelope',
  'transaction',
  'fixed_expense',
  'debt',
  'goal',
];

export const GroupsScreen: React.FC<{ navigation: any; route?: any }> = ({
  navigation,
  route,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { data: user } = useUser();
  const { month, year } = useSelectedMonthYearStore();

  const { data: groups = [], isLoading } = useGroups();
  const { data: invitations = [] } = useGroupInvitations();

  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [activeTab, setActiveTab] = useState(0);
  const [typeFilter, setTypeFilter] = useState<'all' | SharedResourceType>('all');

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GroupDTO | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [viewingEnvelopeShare, setViewingEnvelopeShare] =
    useState<HydratedGroupShareDTO | null>(null);

  const respondInviteMutation = useRespondGroupInvitation();
  const removeMemberMutation = useRemoveGroupMember();
  const revokeShareMutation = useRevokeGroupShare();

  useEffect(() => {
    const paramGroupId = route?.params?.groupId;
    if (paramGroupId && groups.some((g) => g.id === paramGroupId)) {
      setSelectedGroupId(paramGroupId);
      return;
    }
    if (
      groups.length > 0 &&
      (!selectedGroupId || !groups.some((g) => g.id === selectedGroupId))
    ) {
      setSelectedGroupId(groups[0].id);
    } else if (groups.length === 0) {
      setSelectedGroupId('');
    }
  }, [groups, selectedGroupId, route?.params?.groupId]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const { data: sharesData } = useGroupShares(
    activeGroup?.id ?? '',
    year,
    month
  );
  const { data: transfers = [] } = useGroupTransfers(activeGroup?.id ?? '');

  const isOwner = activeGroup?.ownerId === user?.id;

  const otherAcceptedMembers = useMemo(
    () =>
      (activeGroup?.members ?? []).filter(
        (m) => m.status === 'accepted' && m.userId !== user?.id
      ),
    [activeGroup?.members, user?.id]
  );

  const sharedCountByUser = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sharesData?.sharedWithMe ?? []) {
      map.set(s.ownerUserId, (map.get(s.ownerUserId) ?? 0) + 1);
    }
    return map;
  }, [sharesData?.sharedWithMe]);

  const myShares = sharesData?.myShares ?? [];

  const subTabs = [
    { label: t('groups.tabs.shared'), index: 0, icon: 'folder-shared' as const },
    { label: t('groups.tabs.transfers'), index: 1, icon: 'swap-horiz' as const },
    { label: t('groups.tabs.members'), index: 2, icon: 'groups' as const },
  ];

  const renderSharedItem = (item: HydratedGroupShareDTO, hideDivider: boolean) => {
    const ownerName = item.ownerName || item.ownerEmail || '';

    if (item.resourceType === 'envelope') {
      const env = item.data as SharedEnvelopeDataDTO;
      const envColor = env.color || colors.primary.main;
      const txCount = env.transactions?.length ?? 0;
      return (
        <ItemRow
          key={item.id}
          hideDivider={hideDivider}
          avatarBg={hexWithAlpha(envColor, 0.18)}
          avatarIcon="account-balance-wallet"
          avatarIconColor={envColor}
          title={t(env.name)}
          subtitle={
            <>
              <View style={[styles.badge, { borderColor: envColor }]}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: envColor }}>
                  {ownerName}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: colors.text.secondary }}>
                {t('groups.share.envelope_transactions_count', { count: txCount })}
              </Text>
            </>
          }
          amount={
            <Text style={{ fontSize: 14, fontWeight: '800', color: envColor }}>
              {fCurrency(env.amount ?? 0)}
            </Text>
          }
          onPress={() => setViewingEnvelopeShare(item)}
        />
      );
    }

    if (item.resourceType === 'transaction') {
      const tx = item.data as SharedTransactionDataDTO;
      const isDebit = tx.type === 'Debit';
      return (
        <ItemRow
          key={item.id}
          hideDivider={hideDivider}
          avatarBg={isDebit ? colors.error.lighter : colors.success.lighter}
          avatarIcon={isDebit ? 'arrow-upward' : 'arrow-downward'}
          avatarIconColor={isDebit ? colors.error.main : colors.success.main}
          title={translateTransactionDescription(
            t,
            tx.description,
            tx.isTranslatable
          )}
          subtitle={
            <>
              <View style={[styles.badge, { borderColor: colors.info.main }]}>
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: colors.info.main,
                  }}
                >
                  {ownerName}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: colors.text.secondary }}>
                {tx.date ? fDate(tx.date) : ''} • {t(tx.status)}
              </Text>
            </>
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
    }

    if (item.resourceType === 'fixed_expense') {
      const fe = item.data as SharedFixedExpenseDataDTO;
      return (
        <ItemRow
          key={item.id}
          hideDivider={hideDivider}
          avatarBg={colors.warning.lighter}
          avatarIcon="event-repeat"
          avatarIconColor={colors.warning.dark}
          title={fe.description}
          subtitle={
            <>
              <View style={[styles.badge, { borderColor: colors.warning.main }]}>
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: colors.warning.dark,
                  }}
                >
                  {ownerName}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: colors.text.secondary }}>
                {t('settings.fixed_expense.payment_day')}: {fe.paymentDay}
              </Text>
            </>
          }
          amount={
            <Text
              style={{
                fontSize: 14,
                fontWeight: '700',
                color: colors.error.main,
              }}
            >
              {fCurrency(fe.amount)}
            </Text>
          }
        />
      );
    }

    if (item.resourceType === 'debt') {
      const debt = item.data as Debts;
      return (
        <ItemRow
          key={item.id}
          hideDivider={hideDivider}
          avatarBg={colors.error.lighter}
          avatarIcon="account-balance"
          avatarIconColor={colors.error.main}
          title={debt.description}
          subtitle={
            <>
              <View style={[styles.badge, { borderColor: colors.error.main }]}>
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: colors.error.main,
                  }}
                >
                  {ownerName}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: colors.text.secondary }}>
                {debt.installmentsPaid}/{debt.installmentsTotal} •{' '}
                {t('settings.debt.payment_day')}: {debt.paymentDay}
              </Text>
            </>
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
      );
    }

    const goal = item.data as SharedGoalDataDTO;
    return (
      <ItemRow
        key={item.id}
        hideDivider={hideDivider}
        avatarBg={colors.success.lighter}
        avatarIcon="savings"
        avatarIconColor={colors.success.main}
        title={goal.description}
        subtitle={
          <>
            <View style={[styles.badge, { borderColor: colors.success.main }]}>
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: '700',
                  color: colors.success.main,
                }}
              >
                {ownerName}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: colors.text.secondary }}>
              {formatGoalDeadline(t, goal.deadline, goal.monthYear)}
            </Text>
          </>
        }
        amount={
          <Text
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: colors.success.main,
            }}
          >
            {fCurrency(goal.amount)} / {fCurrency(goal.amountTotal)}
          </Text>
        }
      />
    );
  };

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background.default }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {invitations.length > 0 && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.background.paper,
                borderColor: colors.primary.main,
                marginBottom: 14,
              },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text.primary }]}>
              {t('groups.invitations.pending_title', {
                count: invitations.length,
              })}
            </Text>
            {invitations.map((inv) => (
              <View
                key={inv.id}
                style={[
                  styles.inviteRow,
                  { backgroundColor: colors.background.neutral },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '700',
                      color: colors.text.primary,
                    }}
                  >
                    {inv.groupName}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.text.secondary }}>
                    {t('groups.invitations.invited_by', {
                      name: inv.invitedByName || '',
                    })}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <AppButton
                    title={t('groups.invitations.accept')}
                    onPress={() =>
                      respondInviteMutation.mutate({
                        memberId: inv.id,
                        accept: true,
                      })
                    }
                    loading={respondInviteMutation.isPending}
                    style={{ height: 34, paddingHorizontal: 12 }}
                  />
                  <AppButton
                    title={t('groups.invitations.decline')}
                    variant="outlined"
                    color="error"
                    onPress={() =>
                      respondInviteMutation.mutate({
                        memberId: inv.id,
                        accept: false,
                      })
                    }
                    disabled={respondInviteMutation.isPending}
                    style={{ height: 34, paddingHorizontal: 12 }}
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        {isLoading ? (
          <View style={styles.emptyBox}>
            <ActivityIndicator size="large" color={colors.primary.main} />
          </View>
        ) : groups.length === 0 ? (
          <View
            style={[
              styles.card,
              styles.emptyBox,
              {
                backgroundColor: colors.background.paper,
                borderColor: colors.border,
              },
            ]}
          >
            <MaterialIcons
              name="groups"
              size={52}
              color={colors.text.disabled}
            />
            <Text
              style={{
                fontSize: 17,
                fontWeight: '800',
                color: colors.text.primary,
                marginTop: 10,
                textAlign: 'center',
              }}
            >
              {t('groups.empty_title')}
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: colors.text.secondary,
                marginTop: 4,
                marginBottom: 16,
                textAlign: 'center',
              }}
            >
              {t('groups.empty_subtitle')}
            </Text>
            <AppButton
              title={t('groups.create_button')}
              onPress={() => {
                setEditingGroup(null);
                setGroupModalOpen(true);
              }}
            />
          </View>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {groups.map((g) => {
                const selected = g.id === activeGroup?.id;
                return (
                  <TouchableOpacity
                    key={g.id}
                    onPress={() => setSelectedGroupId(g.id)}
                    style={[
                      styles.groupPill,
                      {
                        backgroundColor: selected
                          ? colors.primary.main
                          : colors.background.paper,
                        borderColor: selected
                          ? colors.primary.main
                          : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? '#FFF' : colors.text.primary,
                        fontWeight: '700',
                        fontSize: 13,
                      }}
                    >
                      {g.name}
                    </Text>
                    <Text
                      style={{
                        color: selected
                          ? 'rgba(255,255,255,0.85)'
                          : colors.text.secondary,
                        fontSize: 11,
                      }}
                    >
                      ({g.memberCount})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {activeGroup && (
              <>
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.background.paper,
                      borderColor: colors.border,
                      marginBottom: 12,
                    },
                  ]}
                >
                  <View style={styles.groupHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 18,
                          fontWeight: '800',
                          color: colors.text.primary,
                        }}
                      >
                        {activeGroup.name}
                      </Text>
                      {activeGroup.description ? (
                        <Text
                          style={{
                            fontSize: 12,
                            color: colors.text.secondary,
                            marginTop: 2,
                          }}
                        >
                          {activeGroup.description}
                        </Text>
                      ) : null}
                    </View>

                    {isOwner ? (
                      <TouchableOpacity
                        onPress={() => {
                          setEditingGroup(activeGroup);
                          setGroupModalOpen(true);
                        }}
                        style={{ padding: 6 }}
                      >
                        <MaterialIcons
                          name="edit"
                          size={20}
                          color={colors.primary.main}
                        />
                      </TouchableOpacity>
                    ) : user?.id ? (
                      <TouchableOpacity
                        onPress={() =>
                          removeMemberMutation.mutate({
                            groupId: activeGroup.id,
                            memberUserId: user.id,
                            isSelf: true,
                          })
                        }
                        style={{ padding: 6 }}
                      >
                        <MaterialIcons
                          name="logout"
                          size={20}
                          color={colors.error.main}
                        />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                <ChipTabs
                  tabs={subTabs}
                  activeIndex={activeTab}
                  onChange={setActiveTab}
                  testIDPrefix="groups-subtab"
                />

                {activeTab === 0 && (
                  <View style={{ gap: 14 }}>
                    <AppButton
                      title={t('groups.share.manage_button')}
                      onPress={() =>
                        navigation.navigate('GroupSharesSettings', {
                          groupId: activeGroup.id,
                        })
                      }
                    />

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
                        style={[styles.cardTitle, { color: colors.text.primary }]}
                      >
                        {t('groups.share.shared_with_me_title')}
                      </Text>
                      {otherAcceptedMembers.length === 0 ? (
                        <Text
                          style={[
                            styles.emptyText,
                            { color: colors.text.secondary },
                          ]}
                        >
                          {t('groups.share.no_other_members')}
                        </Text>
                      ) : (
                        otherAcceptedMembers.map((member, idx) => {
                          const count = sharedCountByUser.get(member.userId) ?? 0;
                          return (
                            <ItemRow
                              key={member.userId}
                              hideDivider={idx === otherAcceptedMembers.length - 1}
                              avatarBg={colors.primary.lighter}
                              avatarIcon="person"
                              avatarIconColor={colors.primary.main}
                              title={member.name}
                              subtitle={
                                <>
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      color: colors.text.secondary,
                                    }}
                                  >
                                    {member.email}
                                  </Text>
                                  <View
                                    style={[
                                      styles.badge,
                                      {
                                        borderColor:
                                          count > 0
                                            ? colors.primary.main
                                            : colors.border,
                                      },
                                    ]}
                                  >
                                    <Text
                                      style={{
                                        fontSize: 10,
                                        fontWeight: '700',
                                        color:
                                          count > 0
                                            ? colors.primary.main
                                            : colors.text.secondary,
                                      }}
                                    >
                                      {t('groups.share.items_shared_count', {
                                        count,
                                      })}
                                    </Text>
                                  </View>
                                </>
                              }
                              amount={
                                <MaterialIcons
                                  name="chevron-right"
                                  size={22}
                                  color={colors.text.secondary}
                                />
                              }
                              onPress={() =>
                                navigation.navigate('GroupMemberShared', {
                                  groupId: activeGroup.id,
                                  memberUserId: member.userId,
                                })
                              }
                            />
                          );
                        })
                      )}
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
                        style={[styles.cardTitle, { color: colors.text.primary }]}
                      >
                        {t('groups.share.my_shares_title')}
                      </Text>
                      {myShares.length === 0 ? (
                        <Text
                          style={[
                            styles.emptyText,
                            { color: colors.text.secondary },
                          ]}
                        >
                          {t('groups.share.empty_my_shares')}
                        </Text>
                      ) : (
                        myShares.map((s, idx) => (
                          <ItemRow
                            key={s.id}
                            hideDivider={idx === myShares.length - 1}
                            avatarBg={colors.info.lighter}
                            avatarIcon="share"
                            avatarIconColor={colors.info.dark}
                            title={s.resourceLabel ? t(s.resourceLabel) : ''}
                            subtitle={
                              <>
                                <Text
                                  style={{
                                    fontSize: 11,
                                    color: colors.text.secondary,
                                  }}
                                >
                                  {t(`groups.resource_types.${s.resourceType}`)}
                                </Text>
                                <View
                                  style={[
                                    styles.badge,
                                    { borderColor: colors.primary.main },
                                  ]}
                                >
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      fontWeight: '700',
                                      color: colors.primary.main,
                                    }}
                                  >
                                    {s.shareWithAll
                                      ? t('groups.share.all_members')
                                      : s.targetUserName || ''}
                                  </Text>
                                </View>
                              </>
                            }
                            amount={<View />}
                            inlineAction={
                              <TouchableOpacity
                                onPress={() =>
                                  revokeShareMutation.mutate({
                                    groupId: activeGroup.id,
                                    shareId: s.id,
                                  })
                                }
                                style={{ padding: 6 }}
                              >
                                <MaterialIcons
                                  name="delete-outline"
                                  size={20}
                                  color={colors.error.main}
                                />
                              </TouchableOpacity>
                            }
                          />
                        ))
                      )}
                    </View>
                  </View>
                )}

                {activeTab === 1 && (
                  <View style={{ gap: 12 }}>
                    <AppButton
                      title={t('groups.transfer.button')}
                      onPress={() => setTransferOpen(true)}
                    />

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
                        style={[styles.cardTitle, { color: colors.text.primary }]}
                      >
                        {t('groups.transfer.history_title')}
                      </Text>
                      {transfers.length === 0 ? (
                        <Text
                          style={[
                            styles.emptyText,
                            { color: colors.text.secondary },
                          ]}
                        >
                          {t('groups.transfer.empty')}
                        </Text>
                      ) : (
                        transfers.map((tr, idx) => {
                          const isSent = tr.fromUserId === user?.id;
                          return (
                            <ItemRow
                              key={tr.id}
                              hideDivider={idx === transfers.length - 1}
                              avatarBg={
                                isSent
                                  ? colors.error.lighter
                                  : colors.success.lighter
                              }
                              avatarIcon={
                                isSent ? 'arrow-upward' : 'arrow-downward'
                              }
                              avatarIconColor={
                                isSent
                                  ? colors.error.main
                                  : colors.success.main
                              }
                              title={tr.description}
                              subtitle={
                                <Text
                                  style={{
                                    fontSize: 11,
                                    color: colors.text.secondary,
                                  }}
                                >
                                  {isSent
                                    ? t('groups.transfer.sent_to_label', {
                                        name: tr.toUserName || '',
                                      })
                                    : t('groups.transfer.received_from_label', {
                                        name: tr.fromUserName || '',
                                      })}{' '}
                                  • {fDate(tr.createdAt)}
                                </Text>
                              }
                              amount={
                                <Text
                                  style={{
                                    fontSize: 14,
                                    fontWeight: '800',
                                    color: isSent
                                      ? colors.error.main
                                      : colors.success.main,
                                  }}
                                >
                                  {isSent ? '−' : '+'} {fCurrency(tr.amount)}
                                </Text>
                              }
                            />
                          );
                        })
                      )}
                    </View>
                  </View>
                )}

                {activeTab === 2 && (
                  <View style={{ gap: 12 }}>
                    <AppButton
                      title={t('groups.members.invite_button')}
                      onPress={() => setInviteOpen(true)}
                    />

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
                        style={[styles.cardTitle, { color: colors.text.primary }]}
                      >
                        {t('groups.tabs.members')} ({activeGroup.members.length})
                      </Text>
                      {activeGroup.members.map((m, idx) => {
                        const canRemove =
                          isOwner && m.userId !== activeGroup.ownerId;
                        return (
                          <ItemRow
                            key={m.id}
                            hideDivider={idx === activeGroup.members.length - 1}
                            avatarBg={colors.primary.lighter}
                            avatarIcon="person"
                            avatarIconColor={colors.primary.main}
                            title={m.name}
                            subtitle={
                              <>
                                <Text
                                  style={{
                                    fontSize: 11,
                                    color: colors.text.secondary,
                                  }}
                                >
                                  {m.email}
                                </Text>
                                <View
                                  style={[
                                    styles.badge,
                                    {
                                      borderColor:
                                        m.status === 'pending'
                                          ? colors.warning.main
                                          : colors.primary.main,
                                    },
                                  ]}
                                >
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      fontWeight: '700',
                                      color:
                                        m.status === 'pending'
                                          ? colors.warning.dark
                                          : colors.primary.main,
                                    }}
                                  >
                                    {m.status === 'pending'
                                      ? t('groups.status.pending')
                                      : t(`groups.roles.${m.role}`)}
                                  </Text>
                                </View>
                              </>
                            }
                            amount={<View />}
                            onPress={
                              m.status === 'accepted' && m.userId !== user?.id
                                ? () =>
                                    navigation.navigate('GroupMemberShared', {
                                      groupId: activeGroup.id,
                                      memberUserId: m.userId,
                                    })
                                : undefined
                            }
                            inlineAction={
                              canRemove ? (
                                <TouchableOpacity
                                  onPress={() =>
                                    removeMemberMutation.mutate({
                                      groupId: activeGroup.id,
                                      memberUserId: m.userId,
                                    })
                                  }
                                  style={{ padding: 6 }}
                                >
                                  <MaterialIcons
                                    name="person-remove"
                                    size={20}
                                    color={colors.error.main}
                                  />
                                </TouchableOpacity>
                              ) : undefined
                            }
                          />
                        );
                      })}
                    </View>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      <FloatingAddButton
        onPress={() => {
          setEditingGroup(null);
          setGroupModalOpen(true);
        }}
      />

      <CreateGroupModal
        visible={groupModalOpen}
        onClose={() => {
          setGroupModalOpen(false);
          setEditingGroup(null);
        }}
        editingGroup={editingGroup}
        onCreated={(g) => setSelectedGroupId(g.id)}
      />

      {activeGroup && (
        <>
          <InviteMemberModal
            visible={inviteOpen}
            onClose={() => setInviteOpen(false)}
            groupId={activeGroup.id}
          />
          <ShareWithGroupModal
            visible={shareOpen}
            onClose={() => setShareOpen(false)}
            defaultGroupId={activeGroup.id}
          />
          <GroupTransferModal
            visible={transferOpen}
            onClose={() => setTransferOpen(false)}
            group={activeGroup}
            currentUserId={user?.id}
            year={year}
            month={month}
          />
        </>
      )}

      <SharedEnvelopeTransactionsModal
        visible={Boolean(viewingEnvelopeShare)}
        onClose={() => setViewingEnvelopeShare(null)}
        share={viewingEnvelopeShare}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 95,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 8,
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 20,
    fontSize: 13,
  },
  groupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  smallFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
});
