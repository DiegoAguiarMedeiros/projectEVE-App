import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { AppButton, BaseFormModal } from 'src/shared/ui';
import { useUser } from 'src/features/profile/api/useProfileApi';
import { useListEnvelopes } from 'src/features/envelopes/api/useEnvelopesApi';
import { useListDebts } from 'src/features/debts/api/useDebtsApi';
import { useListGoals } from 'src/features/goals/api/useGoalsApi';
import {
  useGroups,
  useRevokeGroupShare,
  useShareResourceWithGroup,
  useSharesByResource,
} from 'src/features/groups/api/useGroupsApi';
import { SharedResourceType } from 'src/types';
import { fCurrency, hexWithAlpha } from 'src/utils/format';

export interface ShareWithGroupModalProps {
  visible: boolean;
  onClose: () => void;
  resourceType?: SharedResourceType;
  resourceId?: string;
  resourceLabel?: string;
  defaultGroupId?: string;
}

const MENU_RESOURCE_TYPES: SharedResourceType[] = [
  'budget',
  'envelope',
  'debt',
  'goal',
  'income',
];

export const ShareWithGroupModal: React.FC<ShareWithGroupModalProps> = ({
  visible,
  onClose,
  resourceType: fixedType,
  resourceId: fixedId,
  resourceLabel: fixedLabel,
  defaultGroupId,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { data: user } = useUser();
  const { data: groups = [] } = useGroups();

  const isPickerMode = !fixedType || !fixedId;

  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [pickedType, setPickedType] = useState<SharedResourceType>(
    fixedType ?? 'budget'
  );
  const [pickedResourceId, setPickedResourceId] = useState(fixedId ?? '');
  const [audienceMode, setAudienceMode] = useState<'all' | 'specific'>('all');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  const effectiveType = fixedType ?? pickedType;
  const effectiveResourceId = fixedId ?? pickedResourceId;

  const { data: envelopes = [] } = useListEnvelopes();
  const { data: debtsPage } = useListDebts();
  const { data: goalsPage } = useListGoals();

  const { data: activeShares = [] } = useSharesByResource(
    effectiveType,
    effectiveResourceId,
    visible && Boolean(effectiveResourceId)
  );

  const shareMutation = useShareResourceWithGroup();
  const revokeMutation = useRevokeGroupShare();

  useEffect(() => {
    if (visible) {
      setSelectedGroupId(defaultGroupId || groups[0]?.id || '');
      setPickedType(fixedType ?? 'budget');
      setPickedResourceId(fixedId ?? user?.id ?? '');
      setAudienceMode('all');
      setSelectedMemberIds([]);
    }
  }, [visible, defaultGroupId, fixedType, fixedId, groups, user?.id]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId),
    [groups, selectedGroupId]
  );

  const otherMembers = useMemo(
    () =>
      (activeGroup?.members ?? []).filter(
        (m) => m.status === 'accepted' && m.userId !== user?.id
      ),
    [activeGroup, user?.id]
  );

  const isWholePageType =
    effectiveType === 'budget' || effectiveType === 'income';

  const pickerOptions = useMemo(() => {
    if (!isPickerMode || !user?.id) return [];
    switch (effectiveType) {
      case 'budget':
        return [{ id: user.id, label: t('nav.budget') }];
      case 'income':
        return [{ id: user.id, label: t('nav.incomes') }];
      case 'envelope':
        return [
          { id: user.id, label: t('groups.share.all_envelopes') },
          ...envelopes.map((e) => ({ id: e.id, label: t(e.name) })),
        ];
      case 'debt':
        return [
          { id: user.id, label: t('groups.share.all_debts') },
          ...(debtsPage?.data ?? []).map((d) => ({
            id: d.id,
            label: `${d.description} (${fCurrency(d.amount)})`,
          })),
        ];
      case 'goal':
        return [
          { id: user.id, label: t('groups.share.all_goals') },
          ...(goalsPage?.data ?? []).map((g) => ({
            id: g.id,
            label: `${g.description} (${fCurrency(g.amountTotal)})`,
          })),
        ];
      default:
        return [];
    }
  }, [isPickerMode, effectiveType, user?.id, envelopes, debtsPage, goalsPage, t]);

  useEffect(() => {
    if (isPickerMode && pickerOptions.length > 0) {
      if (!pickerOptions.some((o) => o.id === pickedResourceId)) {
        setPickedResourceId(pickerOptions[0].id);
      }
    }
  }, [isPickerMode, pickerOptions, pickedResourceId]);

  const toggleMember = (uid: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const canSubmit =
    groups.length > 0 &&
    Boolean(selectedGroupId) &&
    Boolean(effectiveResourceId) &&
    (audienceMode === 'all' || selectedMemberIds.length > 0);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await shareMutation.mutateAsync({
        groupId: selectedGroupId,
        data: {
          resourceType: effectiveType,
          resourceId: effectiveResourceId,
          shareWithAll: audienceMode === 'all',
          targetUserIds:
            audienceMode === 'specific' ? selectedMemberIds : null,
        },
      });
      if (isPickerMode) {
        onClose();
      } else {
        setSelectedMemberIds([]);
      }
    } catch {
      // handled by mutation onError toast
    }
  };

  return (
    <BaseFormModal
      visible={visible}
      onClose={onClose}
      title={t('groups.share.modal_title')}
      onSubmit={handleSubmit}
      submitLabel={t('groups.share.confirm')}
      loading={shareMutation.isPending}
      disabled={!canSubmit}
    >
      {groups.length === 0 ? (
        <View
          style={[
            styles.infoBox,
            {
              backgroundColor: colors.background.neutral,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={{ fontSize: 13, color: colors.text.secondary }}>
            {t('groups.share.no_groups_hint')}
          </Text>
        </View>
      ) : (
        <>
          {!isPickerMode && (
            <View
              style={[
                styles.infoBox,
                {
                  backgroundColor: colors.background.neutral,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, color: colors.text.secondary }}>
                {t(`groups.resource_types.${effectiveType}`)}
              </Text>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '800',
                  color: colors.text.primary,
                  marginTop: 2,
                }}
              >
                {fixedLabel ? t(fixedLabel) : ''}
              </Text>
            </View>
          )}

          <Text style={[styles.sectionLabel, { color: colors.text.secondary }]}>
            {t('groups.share.select_group')}
          </Text>
          <View style={styles.chipsWrap}>
            {groups.map((g) => {
              const selected = g.id === selectedGroupId;
              return (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => {
                    setSelectedGroupId(g.id);
                    setSelectedMemberIds([]);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? colors.primary.main
                        : colors.background.neutral,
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
                </TouchableOpacity>
              );
            })}
          </View>

          {isPickerMode && (
            <>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: colors.text.secondary, marginTop: 14 },
                ]}
              >
                {t('groups.share.resource_type')}
              </Text>
              <View style={styles.chipsWrap}>
                {MENU_RESOURCE_TYPES.map((rt) => {
                  const selected = rt === pickedType;
                  return (
                    <TouchableOpacity
                      key={rt}
                      onPress={() => {
                        setPickedType(rt);
                        setPickedResourceId(user?.id ?? '');
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? colors.primary.main
                            : colors.background.neutral,
                          borderColor: selected
                            ? colors.primary.main
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? '#FFF' : colors.text.primary,
                          fontWeight: '600',
                          fontSize: 12,
                        }}
                      >
                        {t(`groups.resource_types.${rt}`)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {!isWholePageType && (
                <>
                  <Text
                    style={[
                      styles.sectionLabel,
                      { color: colors.text.secondary, marginTop: 14 },
                    ]}
                  >
                    {t('groups.share.select_item')}
                  </Text>
                  <View style={{ gap: 6 }}>
                    {pickerOptions.map((opt) => {
                      const selected = opt.id === pickedResourceId;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          onPress={() => setPickedResourceId(opt.id)}
                          style={[
                            styles.itemOption,
                            {
                              backgroundColor: selected
                                ? hexWithAlpha(colors.primary.main, 0.14)
                                : colors.background.neutral,
                              borderColor: selected
                                ? colors.primary.main
                                : colors.border,
                            },
                          ]}
                        >
                          <MaterialIcons
                            name={
                              selected
                                ? 'radio-button-checked'
                                : 'radio-button-unchecked'
                            }
                            size={18}
                            color={
                              selected
                                ? colors.primary.main
                                : colors.text.secondary
                            }
                          />
                          <Text
                            numberOfLines={1}
                            style={{
                              flex: 1,
                              color: colors.text.primary,
                              fontWeight: selected ? '700' : '500',
                              fontSize: 13,
                            }}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </>
          )}

          <Text
            style={[
              styles.sectionLabel,
              { color: colors.text.secondary, marginTop: 14 },
            ]}
          >
            {t('groups.share.who_can_view')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <AppButton
              title={t('groups.share.all_members')}
              variant={audienceMode === 'all' ? 'contained' : 'outlined'}
              onPress={() => setAudienceMode('all')}
              style={{ flex: 1, height: 40 }}
            />
            <AppButton
              title={t('groups.share.specific_members')}
              variant={audienceMode === 'specific' ? 'contained' : 'outlined'}
              onPress={() => setAudienceMode('specific')}
              disabled={otherMembers.length === 0}
              style={{ flex: 1, height: 40 }}
            />
          </View>

          {audienceMode === 'specific' && (
            <View style={{ marginTop: 10, gap: 6 }}>
              {otherMembers.map((m) => {
                const checked = selectedMemberIds.includes(m.userId);
                return (
                  <TouchableOpacity
                    key={m.userId}
                    onPress={() => toggleMember(m.userId)}
                    style={[
                      styles.itemOption,
                      {
                        backgroundColor: checked
                          ? hexWithAlpha(colors.primary.main, 0.12)
                          : colors.background.neutral,
                        borderColor: checked
                          ? colors.primary.main
                          : colors.border,
                      },
                    ]}
                  >
                    <MaterialIcons
                      name={checked ? 'check-box' : 'check-box-outline-blank'}
                      size={18}
                      color={
                        checked ? colors.primary.main : colors.text.secondary
                      }
                    />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: '600',
                        color: colors.text.primary,
                      }}
                    >
                      {m.name} ({m.email})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {activeShares.length > 0 && (
            <View style={{ marginTop: 16 }}>
              <Text
                style={[styles.sectionLabel, { color: colors.text.secondary }]}
              >
                {t('groups.share.active_shares')}
              </Text>
              <View style={{ gap: 6 }}>
                {activeShares.map((s) => (
                  <View
                    key={s.id}
                    style={[
                      styles.activeShareRow,
                      {
                        backgroundColor: colors.background.neutral,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: colors.text.primary,
                        }}
                      >
                        {s.groupName || ''}
                      </Text>
                      <Text
                        style={{ fontSize: 11, color: colors.text.secondary }}
                      >
                        {s.shareWithAll
                          ? t('groups.share.all_members')
                          : s.targetUserName || ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() =>
                        revokeMutation.mutate({
                          groupId: s.groupId,
                          shareId: s.id,
                        })
                      }
                      disabled={revokeMutation.isPending}
                      style={{ padding: 4 }}
                    >
                      <MaterialIcons
                        name="delete-outline"
                        size={20}
                        color={colors.error.main}
                      />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>
          )}
        </>
      )}
    </BaseFormModal>
  );
};

const styles = StyleSheet.create({
  infoBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  itemOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  activeShareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
});
