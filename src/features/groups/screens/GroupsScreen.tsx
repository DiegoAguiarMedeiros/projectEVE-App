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
import { getProfileAvatarSource } from 'src/features/profile/constants/avatars';
import {
  useGroupInvitations,
  useGroups,
  useGroupSplits,
  useRemoveGroupMember,
  useRespondGroupInvitation,
} from 'src/features/groups/api/useGroupsApi';
import { CreateGroupModal } from 'src/features/groups/components/CreateGroupModal';
import { InviteMemberModal } from 'src/features/groups/components/InviteMemberModal';
import { GroupDTO } from 'src/types';
import { fCurrency, fDate, hexWithAlpha } from 'src/utils/format';

export const GroupsScreen: React.FC<{ navigation: any; route?: any }> = ({
  route,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { data: user } = useUser();

  const { data: groups = [], isLoading } = useGroups();
  const { data: invitations = [] } = useGroupInvitations();

  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [activeTab, setActiveTab] = useState(0);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GroupDTO | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

  const respondInviteMutation = useRespondGroupInvitation();
  const removeMemberMutation = useRemoveGroupMember();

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

  const { data: splits = [], isLoading: splitsLoading } = useGroupSplits(
    activeGroup?.id ?? ''
  );

  const isOwner = activeGroup?.ownerId === user?.id;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: {
          flex: 1,
          backgroundColor: colors.background.default,
        },
        content: {
          padding: 16,
          paddingBottom: 96,
          gap: 14,
        },
        card: {
          backgroundColor: colors.background.paper,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 14,
        },
        sectionTitle: {
          fontSize: 15,
          fontWeight: '700',
          color: colors.text.primary,
          marginBottom: 10,
        },
        groupChipRow: {
          flexDirection: 'row',
          gap: 8,
        },
        groupChip: {
          paddingHorizontal: 14,
          paddingVertical: 8,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background.paper,
        },
        groupChipActive: {
          borderColor: colors.primary.main,
          backgroundColor: hexWithAlpha(colors.primary.main, 0.14),
        },
        groupChipText: {
          fontSize: 13,
          fontWeight: '600',
          color: colors.text.primary,
        },
        groupChipTextActive: {
          color: colors.primary.main,
        },
        headerRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
        },
        groupTitle: {
          fontSize: 18,
          fontWeight: '800',
          color: colors.text.primary,
        },
        groupDesc: {
          fontSize: 13,
          color: colors.text.secondary,
          marginTop: 2,
        },
        emptyBox: {
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 32,
          paddingHorizontal: 16,
          borderRadius: 14,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.border,
          backgroundColor: colors.background.paper,
          gap: 6,
        },
        emptyTitle: {
          fontSize: 15,
          fontWeight: '700',
          color: colors.text.primary,
          textAlign: 'center',
        },
        emptySub: {
          fontSize: 13,
          color: colors.text.secondary,
          textAlign: 'center',
        },
        splitCard: {
          backgroundColor: colors.background.paper,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 14,
          gap: 10,
        },
        splitTopRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 10,
        },
        splitDesc: {
          fontSize: 15,
          fontWeight: '700',
          color: colors.text.primary,
        },
        splitMeta: {
          fontSize: 12,
          color: colors.text.secondary,
          marginTop: 2,
        },
        splitTotalLabel: {
          fontSize: 11,
          color: colors.text.secondary,
          textAlign: 'right',
        },
        splitTotalValue: {
          fontSize: 15,
          fontWeight: '800',
          color: colors.error.main,
          textAlign: 'right',
        },
        divider: {
          height: 1,
          backgroundColor: colors.border,
        },
        splitWithLabel: {
          fontSize: 12,
          fontWeight: '700',
          color: colors.text.secondary,
        },
        participantRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: colors.background.neutral,
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: 8,
          gap: 8,
        },
        participantName: {
          fontSize: 13,
          fontWeight: '600',
          color: colors.text.primary,
        },
        participantAmount: {
          fontSize: 13,
          fontWeight: '700',
          color: colors.text.primary,
        },
        statusBadge: {
          paddingHorizontal: 8,
          paddingVertical: 2,
          borderRadius: 12,
        },
        statusText: {
          fontSize: 11,
          fontWeight: '700',
        },
        inviteRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: colors.background.neutral,
          borderRadius: 10,
          padding: 12,
          gap: 10,
        },
        smallBtn: {
          paddingVertical: 6,
          paddingHorizontal: 12,
        },
      }),
    [colors]
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary.main} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {invitations.length > 0 && (
          <View style={[styles.card, { borderColor: colors.primary.main, gap: 10 }]}>
            <Text style={styles.sectionTitle}>
              {t('groups.invitations.pending_title', { count: invitations.length })}
            </Text>
            {invitations.map((inv) => (
              <View key={inv.id} style={styles.inviteRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitDesc}>{inv.groupName}</Text>
                  <Text style={styles.splitMeta}>
                    {t('groups.invitations.invited_by', {
                      name: inv.invitedByName || '',
                    })}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <AppButton
                    title={t('groups.invitations.accept')}
                    style={styles.smallBtn}
                    onPress={() =>
                      respondInviteMutation.mutate({ memberId: inv.id, accept: true })
                    }
                    loading={respondInviteMutation.isPending}
                  />
                  <AppButton
                    title={t('groups.invitations.decline')}
                    style={styles.smallBtn}
                    variant="outlined"
                    onPress={() =>
                      respondInviteMutation.mutate({ memberId: inv.id, accept: false })
                    }
                    loading={respondInviteMutation.isPending}
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        {groups.length === 0 ? (
          <View style={styles.emptyBox}>
            <MaterialIcons name="groups" size={48} color={colors.text.secondary} />
            <Text style={styles.emptyTitle}>{t('groups.empty_title')}</Text>
            <Text style={styles.emptySub}>{t('groups.empty_subtitle')}</Text>
            <View style={{ marginTop: 10 }}>
              <AppButton
                title={t('groups.create_button')}
                onPress={() => {
                  setEditingGroup(null);
                  setGroupModalOpen(true);
                }}
              />
            </View>
          </View>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.groupChipRow}
            >
              {groups.map((g) => {
                const selected = g.id === activeGroup?.id;
                return (
                  <TouchableOpacity
                    key={g.id}
                    style={[styles.groupChip, selected && styles.groupChipActive]}
                    onPress={() => setSelectedGroupId(g.id)}
                  >
                    <Text
                      style={[
                        styles.groupChipText,
                        selected && styles.groupChipTextActive,
                      ]}
                    >
                      {g.name} ({g.memberCount})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {activeGroup && (
              <>
                <View style={styles.card}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.groupTitle}>{activeGroup.name}</Text>
                      {!!activeGroup.description && (
                        <Text style={styles.groupDesc}>{activeGroup.description}</Text>
                      )}
                    </View>
                    {isOwner ? (
                      <TouchableOpacity
                        onPress={() => {
                          setEditingGroup(activeGroup);
                          setGroupModalOpen(true);
                        }}
                      >
                        <MaterialIcons name="edit" size={22} color={colors.text.secondary} />
                      </TouchableOpacity>
                    ) : (
                      user?.id && (
                        <AppButton
                          title={t('groups.members.leave')}
                          style={styles.smallBtn}
                          variant="outlined"
                          color="error"
                          onPress={() =>
                            removeMemberMutation.mutate({
                              groupId: activeGroup.id,
                              memberUserId: user.id,
                              isSelf: true,
                            })
                          }
                        />
                      )
                    )}
                  </View>
                </View>

                <ChipTabs
                  tabs={[
                    { label: t('groups.tabs.splits'), index: 0 },
                    { label: t('groups.tabs.members'), index: 1 },
                  ]}
                  activeIndex={activeTab}
                  onChange={setActiveTab}
                />

                {activeTab === 0 ? (
                  splitsLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.primary.main}
                      style={{ marginVertical: 24 }}
                    />
                  ) : splits.length === 0 ? (
                    <View style={styles.emptyBox}>
                      <MaterialIcons
                        name="call-split"
                        size={40}
                        color={colors.text.secondary}
                      />
                      <Text style={styles.emptyTitle}>
                        {t('groups.splits.empty_title')}
                      </Text>
                      <Text style={styles.emptySub}>
                        {t('groups.splits.empty_subtitle')}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ gap: 12 }}>
                      {splits.map((item) => {
                        const isOwnerCurrentUser = item.ownerUserId === user?.id;
                        return (
                          <View key={item.ownerTransactionId} style={styles.splitCard}>
                            <View style={styles.splitTopRow}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.splitDesc}>{item.description}</Text>
                                <Text style={styles.splitMeta}>
                                  {t('groups.splits.paid_by', {
                                    name: isOwnerCurrentUser
                                      ? `${item.ownerName} (${t('groups.splits.you')})`
                                      : item.ownerName,
                                  })}
                                  {' · '}
                                  {fDate(item.date)}
                                </Text>
                              </View>
                              <View>
                                <Text style={styles.splitTotalLabel}>
                                  {t('groups.splits.total_amount')}
                                </Text>
                                <Text style={styles.splitTotalValue}>
                                  {fCurrency(item.totalAmount)}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.divider} />

                            <Text style={styles.splitWithLabel}>
                              {t('groups.splits.split_with')}
                            </Text>

                            <View style={{ gap: 6 }}>
                              {item.participants.map((p) => {
                                const isPaid = p.status === 'paid';
                                const isMe = p.participantUserId === user?.id;
                                const badgeColor = isPaid
                                  ? colors.success.main
                                  : colors.warning.main;
                                return (
                                  <View key={p.id} style={styles.participantRow}>
                                    <View style={{ flex: 1 }}>
                                      <Text style={styles.participantName}>
                                        {isMe
                                          ? `${p.participantName} (${t('groups.splits.you')})`
                                          : p.participantName}
                                      </Text>
                                      {p.percentage != null && (
                                        <Text style={styles.splitMeta}>
                                          {p.percentage}%
                                        </Text>
                                      )}
                                    </View>
                                    <View
                                      style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 8,
                                      }}
                                    >
                                      <Text style={styles.participantAmount}>
                                        {fCurrency(p.amount)}
                                      </Text>
                                      <View
                                        style={[
                                          styles.statusBadge,
                                          { backgroundColor: hexWithAlpha(badgeColor, 0.16) },
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.statusText,
                                            { color: badgeColor },
                                          ]}
                                        >
                                          {isPaid
                                            ? t('groups.splits.status_paid')
                                            : t('groups.splits.status_pending')}
                                        </Text>
                                      </View>
                                    </View>
                                  </View>
                                );
                              })}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )
                ) : (
                  <View style={styles.card}>
                    <View style={[styles.headerRow, { marginBottom: 10 }]}>
                      <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>
                        {t('groups.tabs.members')} ({activeGroup.members.length})
                      </Text>
                      <AppButton
                        title={t('groups.members.invite_button')}
                        style={styles.smallBtn}
                        onPress={() => setInviteOpen(true)}
                      />
                    </View>
                    {activeGroup.members.map((member, idx) => {
                      const canRemove =
                        isOwner && member.userId !== activeGroup.ownerId;
                      const avatarSrc = getProfileAvatarSource(member.avatar);
                      const roleColor =
                        member.status === 'pending'
                          ? colors.warning.main
                          : member.role === 'owner'
                            ? colors.primary.main
                            : colors.text.secondary;
                      return (
                        <ItemRow
                          key={member.id}
                          hideDivider={idx === activeGroup.members.length - 1}
                          avatarBg={hexWithAlpha(colors.primary.main, 0.12)}
                          avatarIcon="person"
                          avatarIconColor={colors.primary.main}
                          avatarImage={avatarSrc}
                          title={member.name}
                          subtitle={
                            <Text style={styles.splitMeta}>{member.email}</Text>
                          }
                          amount={
                            <View
                              style={[
                                styles.statusBadge,
                                { backgroundColor: hexWithAlpha(roleColor, 0.14) },
                              ]}
                            >
                              <Text style={[styles.statusText, { color: roleColor }]}>
                                {member.status === 'pending'
                                  ? t('groups.status.pending')
                                  : t(`groups.roles.${member.role}`)}
                              </Text>
                            </View>
                          }
                          menuActions={
                            canRemove
                              ? [
                                  {
                                    label: t('common.delete'),
                                    iconName: 'delete',
                                    color: 'error',
                                    onPress: () =>
                                      removeMemberMutation.mutate({
                                        groupId: activeGroup.id,
                                        memberUserId: member.userId,
                                      }),
                                  },
                                ]
                              : undefined
                          }
                        />
                      );
                    })}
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
        <InviteMemberModal
          visible={inviteOpen}
          onClose={() => setInviteOpen(false)}
          groupId={activeGroup.id}
        />
      )}
    </View>
  );
};
