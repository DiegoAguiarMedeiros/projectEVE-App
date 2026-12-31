import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { useToast } from 'src/components/Toast';
import { hexWithAlpha } from 'src/utils/format';
import { useListEnvelopes } from 'src/features/envelopes/api/useEnvelopesApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import { useOfflineSyncStore } from 'src/offline/store/useOfflineSyncStore';
import { ConflictResolution, SyncConflictDTO } from 'src/offline/types';
import * as syncService from '../api/syncService';
import {
  ConflictRecordChip,
  ConflictValueTone,
  CreditCardLookupItem,
  EnvelopeLookupItem,
  extractRecordSummaryChips,
  formatConflictFieldValue,
  FormattedConflictValue,
  getConflictDisplayFields,
  getConflictRecordTitle,
} from '../utils/conflictFormatters';

const PAYMENT_METHOD_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
  'envelope.transaction.payment_method.CreditCard': 'credit-card',
  'envelope.transaction.payment_method.DebitCard': 'credit-card',
  'envelope.transaction.payment_method.Cash': 'payments',
  'envelope.transaction.payment_method.BankTransfer': 'swap-horiz',
  'envelope.transaction.payment_method.DirectDebit': 'account-balance',
  'envelope.transaction.payment_method.Pix': 'pix',
  'envelope.transaction.payment_method.Ticket': 'receipt-long',
  'envelope.transaction.payment_method.Reallocation': 'swap-vert',
};

export const SyncConflictsScreen: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const { t } = useTranslation();
  const { colors, isDark } = useAppTheme();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();

  const safeBottom =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  const conflicts = useOfflineSyncStore((s) => s.openConflicts);
  const removeConflict = useOfflineSyncStore((s) => s.removeConflict);

  const { data: envelopesData } = useListEnvelopes();
  const { data: creditCardsData } = useListCreditCards();

  const envelopesMap = useMemo<Record<string, EnvelopeLookupItem>>(() => {
    const map: Record<string, EnvelopeLookupItem> = {};
    if (Array.isArray(envelopesData)) {
      for (const env of envelopesData) {
        map[env.id] = { id: env.id, name: env.name, color: env.color };
      }
    }
    return map;
  }, [envelopesData]);

  const cardsMap = useMemo<Record<string, CreditCardLookupItem>>(() => {
    const map: Record<string, CreditCardLookupItem> = {};
    const list = creditCardsData?.data;
    if (Array.isArray(list)) {
      for (const card of list) {
        map[card.id] = { id: card.id, name: card.name, flag: card.flag };
      }
    }
    return map;
  }, [creditCardsData]);

  const formatCtx = useMemo(
    () => ({ t, envelopesMap, cardsMap }),
    [t, envelopesMap, cardsMap]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [fieldChoices, setFieldChoices] = useState<
    Record<string, 'local' | 'remote'>
  >({});
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const activeConflict = useMemo(() => {
    if (conflicts.length === 0) return null;
    return (
      conflicts[Math.min(activeIndex, conflicts.length - 1)] || conflicts[0]
    );
  }, [conflicts, activeIndex]);

  useEffect(() => {
    if (!activeConflict) return;
    const initChoices: Record<string, 'local' | 'remote'> = {};
    const initCustom: Record<string, string> = {};
    for (const f of getConflictDisplayFields(activeConflict)) {
      initChoices[f] = 'local';
      if (f === 'amount' && activeConflict.localSnapshot?.amount !== undefined) {
        initCustom[f] = String(activeConflict.localSnapshot.amount);
      }
    }
    setFieldChoices(initChoices);
    setCustomValues(initCustom);
  }, [activeConflict]);

  const handleResolve = async (resolution: ConflictResolution) => {
    if (!activeConflict || submitting) return;
    setSubmitting(true);
    try {
      let customPayload: Record<string, any> | undefined;
      if (resolution === 'CUSTOM_MERGE') {
        customPayload = {
          ...(activeConflict.remoteSnapshot || {}),
          ...(activeConflict.autoMergedSnapshot || {}),
        };
        for (const f of getConflictDisplayFields(activeConflict)) {
          if (
            f === 'amount' &&
            customValues[f] !== undefined &&
            customValues[f] !== ''
          ) {
            customPayload[f] = Number(customValues[f]);
          } else if (fieldChoices[f] === 'remote') {
            customPayload[f] = activeConflict.remoteSnapshot?.[f];
          } else {
            customPayload[f] = activeConflict.localSnapshot?.[f];
          }
        }
      }

      await syncService.resolveConflict(activeConflict.id, {
        resolution,
        customPayload,
      });

      removeConflict(activeConflict.id);
      setActiveIndex(0);
      queryClient.invalidateQueries();
      showToast(t('sync.conflicts.resolved_success'), 'success');

      if (useOfflineSyncStore.getState().openConflicts.length === 0) {
        navigation?.goBack?.();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'errors.unexpected';
      showToast(t(msg), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const setAllFieldChoices = (side: 'local' | 'remote') => {
    if (!activeConflict) return;
    const next: Record<string, 'local' | 'remote'> = {};
    for (const f of getConflictDisplayFields(activeConflict)) {
      next[f] = side;
    }
    setFieldChoices(next);
  };

  const getToneColors = (tone?: ConflictValueTone) => {
    if (tone === 'success') {
      return {
        bg: isDark ? 'rgba(34, 197, 94, 0.2)' : '#DCFCE7',
        text: isDark ? '#86EFAC' : '#166534',
        border: isDark ? 'rgba(34, 197, 94, 0.4)' : '#86EFAC',
      };
    }
    if (tone === 'warning') {
      return {
        bg: isDark ? 'rgba(255, 171, 0, 0.2)' : '#FEF3C7',
        text: isDark ? '#FFD666' : '#92400E',
        border: isDark ? 'rgba(255, 171, 0, 0.45)' : '#FCD34D',
      };
    }
    if (tone === 'error') {
      return {
        bg: isDark ? 'rgba(255, 86, 48, 0.2)' : '#FEE2E2',
        text: isDark ? '#FCA5A5' : '#991B1B',
        border: isDark ? 'rgba(255, 86, 48, 0.45)' : '#FCA5A5',
      };
    }
    if (tone === 'info') {
      return {
        bg: isDark ? 'rgba(0, 184, 217, 0.2)' : '#E0F2FE',
        text: isDark ? '#67E8F9' : '#075985',
        border: isDark ? 'rgba(0, 184, 217, 0.45)' : '#7DD3FC',
      };
    }
    return {
      bg: isDark ? 'rgba(145, 158, 171, 0.16)' : '#F4F6F8',
      text: colors.text.primary,
      border: colors.border,
    };
  };

  const renderFormattedValue = (formatted: FormattedConflictValue) => {
    if (formatted.tone && formatted.tone !== 'default') {
      const toneStyle = getToneColors(formatted.tone);
      return (
        <View
          style={[
            styles.valuePill,
            { backgroundColor: toneStyle.bg, borderColor: toneStyle.border },
          ]}
        >
          <Text style={[styles.valuePillText, { color: toneStyle.text }]}>
            {formatted.text}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.inlineValueRow}>
        {formatted.colorDot ? (
          <View
            style={[
              styles.colorDot,
              {
                backgroundColor: formatted.colorDot,
                borderColor: colors.border,
              },
            ]}
          />
        ) : null}
        <Text style={[styles.branchValue, { color: colors.text.primary }]}>
          {formatted.text}
        </Text>
      </View>
    );
  };

  const isValidHexColor = (color?: string): color is string =>
    Boolean(color && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color));

  const renderChipIcon = (chip: ConflictRecordChip, tintColor?: string) => {
    if (chip.colorDot) {
      if (isValidHexColor(chip.colorDot)) {
        return (
          <View
            style={[
              styles.chipDotHalo,
              { backgroundColor: hexWithAlpha(chip.colorDot, 0.24) },
            ]}
          >
            <View
              style={[styles.chipDot, { backgroundColor: chip.colorDot }]}
            />
          </View>
        );
      }
      return (
        <View
          style={[styles.chipDot, { backgroundColor: chip.colorDot }]}
        />
      );
    }
    const iconName: keyof typeof MaterialIcons.glyphMap | null =
      chip.icon === 'date'
        ? 'calendar-today'
        : chip.icon === 'card'
        ? 'credit-card'
        : chip.icon === 'payment'
        ? (chip.paymentMethodKey && PAYMENT_METHOD_ICONS[chip.paymentMethodKey]) ||
          'payments'
        : chip.icon === 'type_debit'
        ? 'arrow-downward'
        : chip.icon === 'type_credit'
        ? 'arrow-upward'
        : chip.icon === 'type'
        ? 'swap-vert'
        : null;
    if (!iconName) return null;
    return (
      <MaterialIcons
        name={iconName}
        size={14}
        color={tintColor || colors.text.secondary}
      />
    );
  };

  const renderModifiedChangesList = (
    conflict: SyncConflictDTO,
    side: 'local' | 'remote'
  ) => {
    const fields = getConflictDisplayFields(conflict);
    const afterSnap =
      side === 'local' ? conflict.localSnapshot : conflict.remoteSnapshot;

    return (
      <View style={styles.changeList}>
        {fields.map((field) => {
          const baseVal = conflict.baseSnapshot?.[field];
          const hasBase =
            baseVal !== undefined && baseVal !== null && baseVal !== '';
          const baseFormatted = formatConflictFieldValue(
            field,
            baseVal,
            formatCtx
          );
          const afterFormatted = formatConflictFieldValue(
            field,
            afterSnap?.[field],
            formatCtx
          );

          return (
            <View
              key={field}
              style={[
                styles.changeItem,
                {
                  backgroundColor: isDark
                    ? 'rgba(13, 16, 21, 0.55)'
                    : 'rgba(255, 255, 255, 0.8)',
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={[styles.changeFieldLabel, { color: colors.text.secondary }]}
              >
                {t(`sync.fields.${field}`, field)}
              </Text>
              <View style={styles.changeArrowRow}>
                {hasBase && (
                  <>
                    <View style={styles.baseValueMuted}>
                      {renderFormattedValue(baseFormatted)}
                    </View>
                    <MaterialIcons
                      name="arrow-forward"
                      size={16}
                      color={colors.text.secondary}
                    />
                  </>
                )}
                {renderFormattedValue(afterFormatted)}
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  if (!activeConflict) {
    return (
      <View
        style={[
          styles.emptyContainer,
          { backgroundColor: colors.background.default },
        ]}
      >
        <MaterialIcons
          name="check-circle"
          size={48}
          color={colors.success.main}
        />
        <Text style={[styles.emptyText, { color: colors.text.secondary }]}>
          {t('sync.conflicts.empty')}
        </Text>
      </View>
    );
  }

  const fields = getConflictDisplayFields(activeConflict);
  const recordTitle = getConflictRecordTitle(activeConflict, t);
  const entityLabel = t(
    `sync.entities.${activeConflict.entityType}`,
    activeConflict.entityType
  );
  const actionLabel = t(
    `sync.actions.${activeConflict.action}`,
    activeConflict.action
  );
  const conflictKindLabel = t(
    `sync.kinds.${activeConflict.conflictKind}`,
    activeConflict.conflictKind
  );
  const explanationText = t(
    `sync.explanations.${activeConflict.conflictKind}`,
    ''
  );
  const summaryChips = extractRecordSummaryChips(activeConflict, formatCtx);

  const alertTone: ConflictValueTone =
    activeConflict.conflictKind === 'DOMAIN_RULE'
      ? 'error'
      : activeConflict.conflictKind === 'FIELD_COLLISION'
      ? 'info'
      : 'warning';
  const alertColors = getToneColors(alertTone);
  const warningAccent = isDark ? colors.warning.light : colors.warning.darker;
  const infoAccent = isDark ? colors.info.light : colors.info.darker;
  const errorAccent = isDark ? colors.error.light : colors.error.darker;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background.default },
      ]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Conflict Switcher Chips */}
        {conflicts.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {conflicts.map((c, idx) => {
              const selected = idx === activeIndex;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setActiveIndex(idx)}
                  style={[
                    styles.switcherChip,
                    {
                      backgroundColor: selected
                        ? colors.error.main
                        : colors.background.paper,
                      borderColor: selected ? colors.error.main : colors.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: selected ? '#FFFFFF' : colors.text.primary,
                      maxWidth: 190,
                    }}
                  >
                    {idx + 1}. {t(`sync.entities.${c.entityType}`, c.entityType)} —{' '}
                    {getConflictRecordTitle(c, t)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Section 1: Record Context Summary */}
        <View
          style={[
            styles.contextCard,
            {
              backgroundColor: colors.background.paper,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.metaBadgeRow}>
            <View
              style={[
                styles.metaBadge,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 86, 48, 0.16)'
                    : 'rgba(255, 86, 48, 0.12)',
                },
              ]}
            >
              <MaterialIcons name="call-split" size={14} color={errorAccent} />
              <Text style={[styles.metaBadgeText, { color: errorAccent }]}>
                {Math.min(activeIndex, conflicts.length - 1) + 1}/{conflicts.length}
              </Text>
            </View>
            <View
              style={[
                styles.metaBadge,
                {
                  backgroundColor: isDark
                    ? 'rgba(145, 158, 171, 0.18)'
                    : '#F4F6F8',
                },
              ]}
            >
              <Text
                style={[styles.metaBadgeText, { color: colors.text.primary }]}
              >
                {entityLabel}
              </Text>
            </View>
            <View
              style={[
                styles.metaBadge,
                {
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: 'transparent',
                },
              ]}
            >
              <Text
                style={[styles.metaBadgeText, { color: colors.text.secondary }]}
              >
                {actionLabel}
              </Text>
            </View>
          </View>

          <Text style={[styles.contextCaption, { color: colors.text.secondary }]}>
            {t('sync.badges.record_summary')}
          </Text>
          <Text style={[styles.entityName, { color: colors.text.primary }]}>
            {recordTitle}
          </Text>

          {summaryChips.length > 0 && (
            <View style={styles.summaryChipsWrap}>
              {summaryChips.map((chip) => {
                const isAmount = chip.icon === 'amount';
                const hasColorDot = isValidHexColor(chip.colorDot);
                const toneStyle =
                  !hasColorDot && chip.tone && chip.tone !== 'default'
                    ? getToneColors(chip.tone)
                    : null;

                const backgroundColor = hasColorDot
                  ? hexWithAlpha(chip.colorDot!, 0.14)
                  : toneStyle
                  ? toneStyle.bg
                  : isAmount
                  ? isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(15, 23, 42, 0.07)'
                  : isDark
                  ? 'rgba(145, 158, 171, 0.14)'
                  : '#F4F6F8';

                const borderColor = hasColorDot
                  ? hexWithAlpha(chip.colorDot!, 0.36)
                  : toneStyle
                  ? toneStyle.border
                  : isAmount
                  ? isDark
                    ? 'rgba(255, 255, 255, 0.18)'
                    : 'rgba(15, 23, 42, 0.16)'
                  : colors.border;

                const textColor = toneStyle ? toneStyle.text : colors.text.primary;

                return (
                  <View
                    key={chip.key}
                    style={[
                      styles.summaryChip,
                      {
                        backgroundColor,
                        borderColor,
                      },
                    ]}
                  >
                    {renderChipIcon(chip, toneStyle ? toneStyle.text : undefined)}
                    <Text
                      style={[
                        styles.summaryChipText,
                        {
                          color: textColor,
                          fontWeight: isAmount ? '800' : toneStyle ? '700' : '600',
                          fontVariant:
                            isAmount || chip.icon === 'date'
                              ? ['tabular-nums']
                              : undefined,
                        },
                      ]}
                    >
                      {chip.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Section 2: Plain-language Explanation */}
        <View
          style={[
            styles.explanationCard,
            {
              backgroundColor: alertColors.bg,
              borderColor: alertColors.border,
            },
          ]}
        >
          <View style={styles.explanationHeader}>
            <MaterialIcons
              name={
                alertTone === 'error'
                  ? 'error-outline'
                  : alertTone === 'info'
                  ? 'info-outline'
                  : 'warning-amber'
              }
              size={20}
              color={alertColors.text}
            />
            <Text style={[styles.explanationTitle, { color: alertColors.text }]}>
              {conflictKindLabel}
            </Text>
          </View>
          <Text style={[styles.explanationBody, { color: colors.text.primary }]}>
            {explanationText}
          </Text>
          {activeConflict.errorCode ? (
            <Text
              style={[styles.errorCodeText, { color: colors.text.secondary }]}
            >
              {t(activeConflict.errorCode)}
            </Text>
          ) : null}
        </View>

        {/* Section 3: Tailored Comparison Body */}
        {activeConflict.conflictKind === 'MODIFY_DELETE' && (
          <View style={styles.statusCardsStack}>
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 171, 0, 0.10)'
                    : '#FFFBEB',
                  borderColor: isDark
                    ? 'rgba(255, 171, 0, 0.45)'
                    : '#FCD34D',
                },
              ]}
            >
              <View style={styles.statusCardHeader}>
                <MaterialIcons
                  name="smartphone"
                  size={18}
                  color={warningAccent}
                />
                <Text
                  style={[styles.statusCardTitle, { color: warningAccent }]}
                >
                  {t('sync.badges.modified_on_app')}
                </Text>
              </View>
              {renderModifiedChangesList(activeConflict, 'local')}
            </View>

            <View
              style={[
                styles.deletedCard,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 86, 48, 0.10)'
                    : '#FEF2F2',
                  borderColor: isDark
                    ? 'rgba(255, 86, 48, 0.45)'
                    : '#FCA5A5',
                },
              ]}
            >
              <View
                style={[
                  styles.deletedIconCircle,
                  {
                    backgroundColor: isDark
                      ? 'rgba(255, 86, 48, 0.2)'
                      : '#FEE2E2',
                  },
                ]}
              >
                <MaterialIcons
                  name="delete-outline"
                  size={26}
                  color={errorAccent}
                />
              </View>
              <Text style={[styles.deletedTitle, { color: errorAccent }]}>
                {t('sync.badges.deleted_on_server')}
              </Text>
            </View>
          </View>
        )}

        {activeConflict.conflictKind === 'DELETE_MODIFY' && (
          <View style={styles.statusCardsStack}>
            <View
              style={[
                styles.deletedCard,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 86, 48, 0.10)'
                    : '#FEF2F2',
                  borderColor: isDark
                    ? 'rgba(255, 86, 48, 0.45)'
                    : '#FCA5A5',
                },
              ]}
            >
              <View
                style={[
                  styles.deletedIconCircle,
                  {
                    backgroundColor: isDark
                      ? 'rgba(255, 86, 48, 0.2)'
                      : '#FEE2E2',
                  },
                ]}
              >
                <MaterialIcons
                  name="delete-outline"
                  size={26}
                  color={errorAccent}
                />
              </View>
              <Text style={[styles.deletedTitle, { color: errorAccent }]}>
                {t('sync.badges.deleted_on_app')}
              </Text>
            </View>

            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: isDark
                    ? 'rgba(0, 184, 217, 0.10)'
                    : '#F0F9FF',
                  borderColor: isDark
                    ? 'rgba(0, 184, 217, 0.45)'
                    : '#7DD3FC',
                },
              ]}
            >
              <View style={styles.statusCardHeader}>
                <MaterialIcons name="cloud" size={18} color={infoAccent} />
                <Text style={[styles.statusCardTitle, { color: infoAccent }]}>
                  {t('sync.badges.modified_on_server')}
                </Text>
              </View>
              {renderModifiedChangesList(activeConflict, 'remote')}
            </View>
          </View>
        )}

        {activeConflict.conflictKind === 'DOMAIN_RULE' && (
          <View style={styles.statusCardsStack}>
            {fields.map((field) => {
              const baseVal = formatConflictFieldValue(
                field,
                activeConflict.baseSnapshot?.[field],
                formatCtx
              );
              const localVal = formatConflictFieldValue(
                field,
                activeConflict.localSnapshot?.[field],
                formatCtx
              );
              const isAmount = field === 'amount';

              return (
                <View
                  key={field}
                  style={[
                    styles.diffCard,
                    {
                      backgroundColor: colors.background.paper,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.diffCardHeader}>
                    <Text
                      style={[styles.fieldLabel, { color: colors.text.primary }]}
                    >
                      {t(`sync.fields.${field}`, field)}
                    </Text>
                    <View
                      style={[
                        styles.beforePill,
                        { borderColor: colors.border },
                      ]}
                    >
                      <Text
                        style={[
                          styles.beforePillText,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.values.original_value', {
                          value: baseVal.text,
                        })}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.inlineValueRow}>
                    <Text
                      style={[
                        styles.domainValueLabel,
                        { color: colors.text.secondary },
                      ]}
                    >
                      {t('sync.conflicts.ours_label')}:
                    </Text>
                    {renderFormattedValue(localVal)}
                  </View>

                  {isAmount && (
                    <View style={styles.customAmountWrap}>
                      <Text
                        style={[
                          styles.customLabel,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.conflicts.custom_amount_label')}
                      </Text>
                      <TextInput
                        keyboardType="decimal-pad"
                        value={customValues[field] ?? ''}
                        onChangeText={(text) =>
                          setCustomValues((prev) => ({ ...prev, [field]: text }))
                        }
                        style={[
                          styles.customInput,
                          {
                            borderColor: colors.border,
                            color: colors.text.primary,
                            backgroundColor: colors.background.default,
                          },
                        ]}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {activeConflict.conflictKind === 'FIELD_COLLISION' && (
          <View style={styles.statusCardsStack}>
            {fields.length > 1 && (
              <View style={styles.quickSelectRow}>
                <TouchableOpacity
                  onPress={() => setAllFieldChoices('local')}
                  style={[
                    styles.quickSelectBtn,
                    { borderColor: colors.warning.main },
                  ]}
                >
                  <MaterialIcons
                    name="smartphone"
                    size={14}
                    color={warningAccent}
                  />
                  <Text
                    style={[styles.quickSelectText, { color: warningAccent }]}
                  >
                    {t('sync.buttons.use_all_app')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setAllFieldChoices('remote')}
                  style={[
                    styles.quickSelectBtn,
                    { borderColor: colors.info.main },
                  ]}
                >
                  <MaterialIcons name="cloud" size={14} color={infoAccent} />
                  <Text style={[styles.quickSelectText, { color: infoAccent }]}>
                    {t('sync.buttons.use_all_server')}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {fields.map((field) => {
              const baseVal = formatConflictFieldValue(
                field,
                activeConflict.baseSnapshot?.[field],
                formatCtx
              );
              const localVal = formatConflictFieldValue(
                field,
                activeConflict.localSnapshot?.[field],
                formatCtx
              );
              const remoteVal = formatConflictFieldValue(
                field,
                activeConflict.remoteSnapshot?.[field],
                formatCtx
              );
              const isLocalSelected = fieldChoices[field] !== 'remote';

              return (
                <View
                  key={field}
                  style={[
                    styles.diffCard,
                    {
                      backgroundColor: colors.background.paper,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.diffCardHeader}>
                    <Text
                      style={[styles.fieldLabel, { color: colors.text.primary }]}
                    >
                      {t(`sync.fields.${field}`, field)}
                    </Text>
                    <View
                      style={[
                        styles.beforePill,
                        { borderColor: colors.border },
                      ]}
                    >
                      <Text
                        style={[
                          styles.beforePillText,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.values.original_value', {
                          value: baseVal.text,
                        })}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isLocalSelected }}
                    onPress={() =>
                      setFieldChoices((prev) => ({ ...prev, [field]: 'local' }))
                    }
                    style={[
                      styles.branchBox,
                      {
                        borderColor: isLocalSelected
                          ? colors.warning.main
                          : colors.border,
                        backgroundColor: isLocalSelected
                          ? isDark
                            ? 'rgba(255, 171, 0, 0.16)'
                            : '#FFFBEB'
                          : colors.background.default,
                      },
                    ]}
                  >
                    <View style={styles.branchHeaderRow}>
                      <View style={styles.branchLabelRow}>
                        <MaterialIcons
                          name="smartphone"
                          size={16}
                          color={
                            isLocalSelected
                              ? warningAccent
                              : colors.text.secondary
                          }
                        />
                        <Text
                          style={[
                            styles.branchTitle,
                            {
                              color: isLocalSelected
                                ? warningAccent
                                : colors.text.secondary,
                            },
                          ]}
                        >
                          {t('sync.conflicts.ours_label')}
                        </Text>
                      </View>
                      <MaterialIcons
                        name={
                          isLocalSelected
                            ? 'check-circle'
                            : 'radio-button-unchecked'
                        }
                        size={20}
                        color={
                          isLocalSelected
                            ? colors.warning.main
                            : colors.text.disabled
                        }
                      />
                    </View>
                    {renderFormattedValue(localVal)}
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="radio"
                    accessibilityState={{ checked: !isLocalSelected }}
                    onPress={() =>
                      setFieldChoices((prev) => ({
                        ...prev,
                        [field]: 'remote',
                      }))
                    }
                    style={[
                      styles.branchBox,
                      {
                        borderColor: !isLocalSelected
                          ? colors.info.main
                          : colors.border,
                        backgroundColor: !isLocalSelected
                          ? isDark
                            ? 'rgba(0, 184, 217, 0.16)'
                            : '#F0F9FF'
                          : colors.background.default,
                      },
                    ]}
                  >
                    <View style={styles.branchHeaderRow}>
                      <View style={styles.branchLabelRow}>
                        <MaterialIcons
                          name="cloud"
                          size={16}
                          color={
                            !isLocalSelected
                              ? infoAccent
                              : colors.text.secondary
                          }
                        />
                        <Text
                          style={[
                            styles.branchTitle,
                            {
                              color: !isLocalSelected
                                ? infoAccent
                                : colors.text.secondary,
                            },
                          ]}
                        >
                          {t('sync.conflicts.theirs_label')}
                        </Text>
                      </View>
                      <MaterialIcons
                        name={
                          !isLocalSelected
                            ? 'check-circle'
                            : 'radio-button-unchecked'
                        }
                        size={20}
                        color={
                          !isLocalSelected
                            ? colors.info.main
                            : colors.text.disabled
                        }
                      />
                    </View>
                    {renderFormattedValue(remoteVal)}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Tailored Resolution Footer with Android Safe Area */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.background.paper,
            borderTopColor: colors.border,
            paddingBottom: 14 + safeBottom,
          },
        ]}
      >
        {submitting ? (
          <ActivityIndicator size="small" color={colors.primary.main} />
        ) : activeConflict.conflictKind === 'MODIFY_DELETE' ? (
          <View style={styles.footerRow}>
            <TouchableOpacity
              testID="resolve-keep-remote"
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { borderColor: colors.error.main, borderWidth: 1.5 },
              ]}
              onPress={() => handleResolve('KEEP_REMOTE')}
            >
              <MaterialIcons
                name="delete-outline"
                size={16}
                color={errorAccent}
              />
              <Text style={[styles.actionBtnText, { color: errorAccent }]}>
                {t('sync.buttons.keep_deletion')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="resolve-keep-local"
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { backgroundColor: colors.warning.main },
              ]}
              onPress={() => handleResolve('KEEP_LOCAL')}
            >
              <MaterialIcons name="restore" size={16} color="#1C252E" />
              <Text style={[styles.actionBtnText, { color: '#1C252E' }]}>
                {t('sync.buttons.restore_app_version')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : activeConflict.conflictKind === 'DELETE_MODIFY' ? (
          <View style={styles.footerRow}>
            <TouchableOpacity
              testID="resolve-keep-local"
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { borderColor: colors.error.main, borderWidth: 1.5 },
              ]}
              onPress={() => handleResolve('KEEP_LOCAL')}
            >
              <MaterialIcons
                name="delete-outline"
                size={16}
                color={errorAccent}
              />
              <Text style={[styles.actionBtnText, { color: errorAccent }]}>
                {t('sync.buttons.confirm_deletion')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="resolve-keep-remote"
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { backgroundColor: colors.info.main },
              ]}
              onPress={() => handleResolve('KEEP_REMOTE')}
            >
              <MaterialIcons name="cloud" size={16} color="#FFFFFF" />
              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                {t('sync.buttons.keep_server_version')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : activeConflict.conflictKind === 'DOMAIN_RULE' ? (
          <View style={styles.footerRow}>
            <TouchableOpacity
              testID="resolve-keep-remote"
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { borderColor: colors.border, borderWidth: 1.5 },
              ]}
              onPress={() => handleResolve('KEEP_REMOTE')}
            >
              <Text
                style={[styles.actionBtnText, { color: colors.text.primary }]}
              >
                {t('sync.buttons.discard_offline')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="resolve-custom-merge"
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { backgroundColor: colors.primary.main },
              ]}
              onPress={() => handleResolve('CUSTOM_MERGE')}
            >
              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                {t('sync.buttons.save_adjusted')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.footerRow}>
              <TouchableOpacity
                testID="resolve-keep-remote"
                style={[
                  styles.actionBtn,
                  styles.flexBtn,
                  { borderColor: colors.info.main, borderWidth: 1.5 },
                ]}
                onPress={() => handleResolve('KEEP_REMOTE')}
              >
                <Text style={[styles.actionBtnText, { color: infoAccent }]}>
                  {t('sync.conflicts.keep_remote')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="resolve-keep-local"
                style={[
                  styles.actionBtn,
                  styles.flexBtn,
                  { borderColor: colors.warning.main, borderWidth: 1.5 },
                ]}
                onPress={() => handleResolve('KEEP_LOCAL')}
              >
                <Text style={[styles.actionBtnText, { color: warningAccent }]}>
                  {t('sync.conflicts.keep_local')}
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              testID="resolve-custom-merge"
              style={[
                styles.actionBtn,
                { backgroundColor: colors.primary.main },
              ]}
              onPress={() => handleResolve('CUSTOM_MERGE')}
            >
              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                {t('sync.buttons.confirm_selected')}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  switcherChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  contextCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  metaBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  metaBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  contextCaption: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  entityName: {
    fontSize: 18,
    fontWeight: '800',
  },
  summaryChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  summaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  summaryChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipDotHalo: {
    width: 12,
    height: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  explanationCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  explanationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  explanationTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  explanationBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  errorCodeText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  statusCardsStack: {
    gap: 12,
  },
  statusCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  statusCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusCardTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  changeList: {
    gap: 8,
  },
  changeItem: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  changeFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  changeArrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  baseValueMuted: {
    opacity: 0.78,
  },
  deletedCard: {
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  deletedIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletedTitle: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  quickSelectRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  quickSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickSelectText: {
    fontSize: 11,
    fontWeight: '700',
  },
  diffCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  diffCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  beforePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  beforePillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  branchBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 8,
  },
  branchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  branchLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  branchTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  branchValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  inlineValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  valuePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  valuePillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  domainValueLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  customAmountWrap: {
    marginTop: 4,
    gap: 4,
  },
  customLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  customInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flexBtn: {
    flex: 1,
  },
  actionBtn: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
});
