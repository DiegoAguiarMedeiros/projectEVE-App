import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import * as apiService from 'src/api/services';
import { useToast } from 'src/components/Toast';
import { CurrencyInput } from 'src/shared/ui';
import { fCurrency, hexWithAlpha } from 'src/utils/format';
import {
  useListEnvelopes,
  useListEnvelopesWithAmount,
} from 'src/features/envelopes/api/useEnvelopesApi';
import { useListCreditCards } from 'src/features/settings/api/useSettingsApi';
import { useOfflineSyncStore } from 'src/offline/store/useOfflineSyncStore';
import { ConflictResolution, SyncConflictDTO } from 'src/offline/types';
import * as syncService from '../api/syncService';
import {
  ConflictRecordChip,
  ConflictValueTone,
  CreditCardLookupItem,
  EnvelopeLookupItem,
  extractBudgetReallocationContext,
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
  const [fromEnvelopeId, setFromEnvelopeId] = useState('');
  const [reallocAmount, setReallocAmount] = useState('');
  const [reallocError, setReallocError] = useState<string | null>(null);
  const [reallocating, setReallocating] = useState(false);
  const autoFilledKeyRef = useRef<string>('');

  const activeConflict = useMemo(() => {
    if (conflicts.length === 0) return null;
    return (
      conflicts[Math.min(activeIndex, conflicts.length - 1)] || conflicts[0]
    );
  }, [conflicts, activeIndex]);

  const budgetReallocCtx = useMemo(
    () =>
      activeConflict ? extractBudgetReallocationContext(activeConflict) : null,
    [activeConflict]
  );

  const nowDate = new Date();
  const { data: monthlyEnvelopesData } = useListEnvelopesWithAmount(
    budgetReallocCtx?.year ?? nowDate.getFullYear(),
    budgetReallocCtx?.month ?? nowDate.getMonth() + 1,
    Boolean(budgetReallocCtx)
  );

  const monthlyEnvelopes = useMemo(() => {
    const monthlyList = Array.isArray(monthlyEnvelopesData)
      ? monthlyEnvelopesData
      : [];
    const monthlyById = new Map(monthlyList.map((e) => [e.id, e]));
    const base =
      Array.isArray(envelopesData) && envelopesData.length > 0
        ? envelopesData
        : monthlyList;
    return base.map((env) => {
      const monthly = monthlyById.get(env.id);
      return {
        id: env.id,
        name: env.name,
        color: env.color,
        amount:
          Math.round(Number(monthly?.amount ?? env.amount ?? 0) * 100) / 100,
      };
    });
  }, [envelopesData, monthlyEnvelopesData]);

  const targetEnvelope = useMemo(
    () =>
      budgetReallocCtx
        ? monthlyEnvelopes.find((e) => e.id === budgetReallocCtx.targetEnvelopeId)
        : undefined,
    [budgetReallocCtx, monthlyEnvelopes]
  );

  const currentAvailable = targetEnvelope?.amount ?? 0;

  const activeFields = useMemo(
    () => (activeConflict ? getConflictDisplayFields(activeConflict) : []),
    [activeConflict]
  );

  const effectiveRequired = useMemo(() => {
    if (!budgetReallocCtx || !activeConflict) return 0;
    const rawCustom = customValues.amount;
    if (
      activeFields.includes('amount') &&
      rawCustom !== undefined &&
      rawCustom !== '' &&
      !Number.isNaN(Number(rawCustom))
    ) {
      const customAmt = Number(rawCustom);
      const prevSnap =
        activeConflict.remoteSnapshot || activeConflict.baseSnapshot;
      const prevAmt = Number(prevSnap?.amount ?? 0);
      const prevCompleted = prevSnap?.status === 'transaction.status.completed';
      const nextStatus =
        activeConflict.autoMergedSnapshot?.status ??
        activeConflict.localSnapshot?.status ??
        prevSnap?.status;
      const nextCompleted = nextStatus === 'transaction.status.completed';
      if (activeConflict.action === 'CREATE') {
        return Math.max(0, Math.round(customAmt * 100) / 100);
      }
      const oldComp = prevCompleted ? prevAmt : 0;
      const newComp = nextCompleted ? customAmt : 0;
      const delta = Math.round((newComp - oldComp) * 100) / 100;
      return delta > 0 ? delta : Math.max(0, Math.round(customAmt * 100) / 100);
    }
    return budgetReallocCtx.requiredDelta;
  }, [budgetReallocCtx, activeConflict, activeFields, customValues.amount]);

  const missingAmount = useMemo(
    () =>
      Math.max(0, Math.round((effectiveRequired - currentAvailable) * 100) / 100),
    [effectiveRequired, currentAvailable]
  );

  const sourceEnvelopes = useMemo(() => {
    if (!budgetReallocCtx) return [];
    return monthlyEnvelopes
      .filter(
        (e) =>
          e.id !== budgetReallocCtx.targetEnvelopeId && Number(e.amount ?? 0) > 0
      )
      .sort((a, b) => Number(b.amount ?? 0) - Number(a.amount ?? 0));
  }, [budgetReallocCtx, monthlyEnvelopes]);

  useEffect(() => {
    if (!activeConflict) return;
    const initChoices: Record<string, 'local' | 'remote'> = {};
    const initCustom: Record<string, string> = {};
    for (const f of getConflictDisplayFields(activeConflict)) {
      initChoices[f] = 'local';
      if (f === 'amount') {
        const mergedAmt =
          activeConflict.autoMergedSnapshot?.amount ??
          activeConflict.localSnapshot?.amount;
        if (mergedAmt !== undefined) {
          initCustom[f] = String(mergedAmt);
        }
      }
    }
    setFieldChoices(initChoices);
    setCustomValues(initCustom);
    setReallocError(null);
    setFromEnvelopeId('');
    setReallocAmount('');
    autoFilledKeyRef.current = '';
  }, [activeConflict]);

  useEffect(() => {
    if (!activeConflict || !budgetReallocCtx || sourceEnvelopes.length === 0) {
      return;
    }
    const validCurrent = sourceEnvelopes.find((e) => e.id === fromEnvelopeId);
    const selectedSource =
      validCurrent ??
      sourceEnvelopes.find((e) => Number(e.amount ?? 0) >= missingAmount) ??
      sourceEnvelopes[0];

    if (!validCurrent && selectedSource) {
      setFromEnvelopeId(selectedSource.id);
    }

    const fillKey = `${activeConflict.id}:${selectedSource?.id ?? ''}:${missingAmount}`;
    if (selectedSource && autoFilledKeyRef.current !== fillKey && missingAmount > 0) {
      const suggested = Math.min(missingAmount, Number(selectedSource.amount ?? 0));
      setReallocAmount(suggested > 0 ? suggested.toFixed(2) : '');
      setReallocError(null);
      autoFilledKeyRef.current = fillKey;
    }
  }, [activeConflict, budgetReallocCtx, sourceEnvelopes, fromEnvelopeId, missingAmount]);

  const buildCustomPayload = (): Record<string, any> | undefined => {
    if (!activeConflict) return undefined;
    const { entries: _rEntries, ...remoteClean } =
      activeConflict.remoteSnapshot || {};
    const { entries: _aEntries, ...autoMergedClean } =
      activeConflict.autoMergedSnapshot || {};
    const customPayload: Record<string, any> = {
      ...remoteClean,
      ...autoMergedClean,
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
    return customPayload;
  };

  const handleResolve = async (resolution: ConflictResolution) => {
    if (!activeConflict || submitting || reallocating) return;
    setSubmitting(true);
    try {
      const customPayload =
        resolution === 'CUSTOM_MERGE' ? buildCustomPayload() : undefined;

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

  const handleReallocate = async (applyAfter: boolean) => {
    if (!activeConflict || !budgetReallocCtx || submitting || reallocating) {
      return;
    }
    const selectedSource = sourceEnvelopes.find((e) => e.id === fromEnvelopeId);
    if (!selectedSource) {
      setReallocError(t('envelope.validation.select_target'));
      return;
    }
    const numAmount = Number(reallocAmount);
    if (!reallocAmount || Number.isNaN(numAmount) || numAmount <= 0) {
      setReallocError(t('envelope.validation.amount_positive'));
      return;
    }
    if (numAmount > Number(selectedSource.amount ?? 0)) {
      setReallocError(t('envelope.validation.insufficient_funds'));
      return;
    }

    setReallocError(null);
    setReallocating(true);
    try {
      await apiService.transferEnvelopeBalance({
        fromEnvelopeId: selectedSource.id,
        toEnvelopeId: budgetReallocCtx.targetEnvelopeId,
        amount: numAmount,
        year: budgetReallocCtx.year,
        month: budgetReallocCtx.month,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['envelopes'] }),
        queryClient.refetchQueries({
          queryKey: [
            'envelopes',
            'with-amount',
            budgetReallocCtx.year,
            budgetReallocCtx.month,
          ],
        }),
      ]);

      if (applyAfter) {
        const customPayload = buildCustomPayload();
        await syncService.resolveConflict(activeConflict.id, {
          resolution: 'CUSTOM_MERGE',
          customPayload,
        });
        removeConflict(activeConflict.id);
        setActiveIndex(0);
        queryClient.invalidateQueries();
        showToast(t('sync.reallocation.success_and_applied'), 'success');
        if (useOfflineSyncStore.getState().openConflicts.length === 0) {
          navigation?.goBack?.();
        }
      } else {
        const remainingAfter = Math.max(
          0,
          Math.round((missingAmount - numAmount) * 100) / 100
        );
        autoFilledKeyRef.current = '';
        setReallocAmount('');
        showToast(
          remainingAfter > 0
            ? t('sync.reallocation.success_partial', {
                amount: fCurrency(remainingAfter),
              })
            : t('sync.reallocation.success_only'),
          'success'
        );
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || 'notifications.envelopes.error_transfer';
      showToast(t(msg), 'error');
    } finally {
      setReallocating(false);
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
            {budgetReallocCtx && (() => {
              const targetEnvelopeName = targetEnvelope
                ? t(targetEnvelope.name, targetEnvelope.name)
                : t('sync.entities.envelopes');
              const periodLabel = `${String(budgetReallocCtx.month).padStart(2, '0')}/${budgetReallocCtx.year}`;
              const selectedSource = sourceEnvelopes.find(
                (e) => e.id === fromEnvelopeId
              );
              const selectedSourceAvailable = Number(selectedSource?.amount ?? 0);
              const parsedTransfer = Number(reallocAmount || 0);
              const isTransferValid =
                Boolean(selectedSource) &&
                !Number.isNaN(parsedTransfer) &&
                parsedTransfer > 0 &&
                parsedTransfer <= selectedSourceAvailable;
              const coversDeficit =
                isTransferValid && parsedTransfer >= missingAmount;
              const primaryTone = missingAmount <= 0 ? 'success' : 'warning';
              const statusColors = getToneColors(primaryTone);

              return (
                <View
                  testID="budget-reallocation-card"
                  style={[
                    styles.reallocCard,
                    {
                      backgroundColor:
                        missingAmount <= 0
                          ? isDark
                            ? 'rgba(34, 197, 94, 0.10)'
                            : '#F0FDF4'
                          : isDark
                          ? 'rgba(24, 119, 242, 0.08)'
                          : '#F0F7FF',
                      borderColor:
                        missingAmount <= 0
                          ? isDark
                            ? 'rgba(34, 197, 94, 0.45)'
                            : '#86EFAC'
                          : isDark
                          ? 'rgba(24, 119, 242, 0.4)'
                          : '#93C5FD',
                    },
                  ]}
                >
                  <View style={styles.reallocHeader}>
                    <View
                      style={[
                        styles.reallocIconBox,
                        {
                          backgroundColor:
                            missingAmount <= 0
                              ? isDark
                                ? 'rgba(34, 197, 94, 0.2)'
                                : '#DCFCE7'
                              : isDark
                              ? 'rgba(24, 119, 242, 0.2)'
                              : '#DBEAFE',
                        },
                      ]}
                    >
                      <MaterialIcons
                        name={missingAmount <= 0 ? 'check-circle-outline' : 'swap-horiz'}
                        size={18}
                        color={
                          missingAmount <= 0
                            ? isDark
                              ? '#86EFAC'
                              : '#166534'
                            : colors.primary.main
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.reallocTitle,
                          { color: colors.text.primary },
                        ]}
                      >
                        {t('sync.reallocation.title', {
                          envelope: targetEnvelopeName,
                        })}
                      </Text>
                      <Text
                        style={[
                          styles.reallocSubtitle,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.reallocation.subtitle')}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.beforePill,
                        { borderColor: colors.border },
                      ]}
                    >
                      <Text
                        style={[
                          styles.beforePillText,
                          {
                            color: colors.text.secondary,
                            fontVariant: ['tabular-nums'],
                          },
                        ]}
                      >
                        {periodLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.reallocMetricsRow}>
                    <View
                      style={[
                        styles.reallocMetricBox,
                        {
                          backgroundColor: colors.background.paper,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.reallocMetricLabel,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.reallocation.available')}
                      </Text>
                      <Text
                        style={[
                          styles.reallocMetricValue,
                          { color: colors.text.primary },
                        ]}
                      >
                        {fCurrency(currentAvailable)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.reallocMetricBox,
                        {
                          backgroundColor: colors.background.paper,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.reallocMetricLabel,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.reallocation.required')}
                      </Text>
                      <Text
                        style={[
                          styles.reallocMetricValue,
                          { color: colors.text.primary },
                        ]}
                      >
                        {fCurrency(effectiveRequired)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.reallocStatusPill,
                        {
                          backgroundColor: statusColors.bg,
                          borderColor: statusColors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.reallocStatusText,
                          { color: statusColors.text },
                        ]}
                      >
                        {missingAmount <= 0
                          ? t('sync.reallocation.sufficient')
                          : t('sync.reallocation.missing', {
                              amount: fCurrency(missingAmount),
                            })}
                      </Text>
                    </View>
                  </View>

                  {missingAmount <= 0 ? (
                    <Text
                      style={[
                        styles.reallocHint,
                        { color: statusColors.text },
                      ]}
                    >
                      {t('sync.reallocation.sufficient_hint', {
                        envelope: targetEnvelopeName,
                      })}
                    </Text>
                  ) : sourceEnvelopes.length === 0 ? (
                    <Text
                      style={[
                        styles.reallocHint,
                        { color: colors.text.secondary },
                      ]}
                    >
                      {t('sync.reallocation.no_source_available', {
                        period: periodLabel,
                      })}
                    </Text>
                  ) : (
                    <View style={styles.reallocForm}>
                      <Text
                        style={[
                          styles.customLabel,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {t('sync.reallocation.source_label')}
                      </Text>
                      <View style={styles.reallocSourceList}>
                        {sourceEnvelopes.map((env) => {
                          const selected = env.id === fromEnvelopeId;
                          const dotColor = isValidHexColor(env.color)
                            ? env.color
                            : colors.primary.main;
                          return (
                            <TouchableOpacity
                              key={env.id}
                              testID={`realloc-source-${env.id}`}
                              disabled={reallocating || submitting}
                              onPress={() => {
                                setFromEnvelopeId(env.id);
                                const suggested = Math.min(
                                  missingAmount,
                                  Number(env.amount ?? 0)
                                );
                                setReallocAmount(
                                  suggested > 0 ? suggested.toFixed(2) : ''
                                );
                                autoFilledKeyRef.current = `${activeConflict.id}:${env.id}:${missingAmount}`;
                                setReallocError(null);
                              }}
                              style={[
                                styles.reallocSourceItem,
                                {
                                  backgroundColor: selected
                                    ? isDark
                                      ? 'rgba(24, 119, 242, 0.18)'
                                      : '#EFF6FF'
                                    : colors.background.paper,
                                  borderColor: selected
                                    ? colors.primary.main
                                    : colors.border,
                                },
                              ]}
                            >
                              <View style={styles.inlineValueRow}>
                                <View
                                  style={[
                                    styles.chipDot,
                                    { backgroundColor: dotColor },
                                  ]}
                                />
                                <Text
                                  style={[
                                    styles.reallocSourceName,
                                    { color: colors.text.primary },
                                  ]}
                                >
                                  {t(env.name, env.name)}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  styles.reallocSourceAmount,
                                  { color: colors.text.secondary },
                                ]}
                              >
                                {fCurrency(Number(env.amount ?? 0))}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <CurrencyInput
                        label={t('sync.reallocation.amount_label')}
                        value={reallocAmount}
                        editable={!reallocating && !submitting}
                        onChange={(raw) => {
                          setReallocAmount(raw);
                          setReallocError(null);
                        }}
                        error={Boolean(reallocError)}
                        helperText={reallocError}
                      />

                      {selectedSource &&
                        selectedSourceAvailable >= missingAmount &&
                        Math.abs(parsedTransfer - missingAmount) > 0.009 && (
                          <TouchableOpacity
                            onPress={() => {
                              setReallocAmount(missingAmount.toFixed(2));
                              setReallocError(null);
                            }}
                            style={[
                              styles.quickSelectBtn,
                              {
                                alignSelf: 'flex-start',
                                borderColor: colors.primary.main,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.quickSelectText,
                                { color: colors.primary.main },
                              ]}
                            >
                              {t('sync.reallocation.use_missing', {
                                amount: fCurrency(missingAmount),
                              })}
                            </Text>
                          </TouchableOpacity>
                        )}

                      {reallocating ? (
                        <ActivityIndicator
                          size="small"
                          color={colors.primary.main}
                          style={{ marginVertical: 6 }}
                        />
                      ) : coversDeficit ? (
                        <View style={styles.footerRow}>
                          <TouchableOpacity
                            testID="reallocate-only"
                            disabled={!isTransferValid || submitting}
                            style={[
                              styles.actionBtn,
                              styles.flexBtn,
                              {
                                borderColor: colors.primary.main,
                                borderWidth: 1.5,
                                opacity: isTransferValid ? 1 : 0.5,
                              },
                            ]}
                            onPress={() => handleReallocate(false)}
                          >
                            <Text
                              style={[
                                styles.actionBtnText,
                                { color: colors.primary.main },
                              ]}
                            >
                              {t('sync.buttons.reallocate_only')}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            testID="reallocate-and-apply"
                            disabled={!isTransferValid || submitting}
                            style={[
                              styles.actionBtn,
                              styles.flexBtn,
                              {
                                backgroundColor: colors.success.main,
                                opacity: isTransferValid ? 1 : 0.5,
                              },
                            ]}
                            onPress={() => handleReallocate(true)}
                          >
                            <MaterialIcons
                              name="swap-horiz"
                              size={16}
                              color="#FFFFFF"
                            />
                            <Text
                              style={[styles.actionBtnText, { color: '#FFFFFF' }]}
                            >
                              {t('sync.buttons.reallocate_and_apply')}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          testID="reallocate-partial"
                          disabled={!isTransferValid || submitting}
                          style={[
                            styles.actionBtn,
                            {
                              backgroundColor: colors.primary.main,
                              opacity: isTransferValid ? 1 : 0.5,
                            },
                          ]}
                          onPress={() => handleReallocate(false)}
                        >
                          <MaterialIcons
                            name="swap-horiz"
                            size={16}
                            color="#FFFFFF"
                          />
                          <Text
                            style={[styles.actionBtnText, { color: '#FFFFFF' }]}
                          >
                            {t('sync.buttons.reallocate_amount', {
                              amount: fCurrency(
                                isTransferValid ? parsedTransfer : 0
                              ),
                            })}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}
                </View>
              );
            })()}

            {fields.map((field) => {
              const baseVal = formatConflictFieldValue(
                field,
                activeConflict.baseSnapshot?.[field],
                formatCtx
              );
              const localVal = formatConflictFieldValue(
                field,
                activeConflict.autoMergedSnapshot?.[field] ??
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
              disabled={submitting || reallocating}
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
              disabled={submitting || reallocating}
              style={[
                styles.actionBtn,
                styles.flexBtn,
                { backgroundColor: colors.primary.main },
              ]}
              onPress={() => handleResolve('CUSTOM_MERGE')}
            >
              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                {fields.includes('amount')
                  ? t('sync.buttons.save_adjusted')
                  : t('sync.buttons.apply_change')}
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
  reallocCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  reallocHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  reallocIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reallocTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  reallocSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  reallocMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'stretch',
  },
  reallocMetricBox: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    gap: 2,
  },
  reallocMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  reallocMetricValue: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  reallocStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  reallocStatusText: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  reallocHint: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  reallocForm: {
    gap: 10,
  },
  reallocSourceList: {
    gap: 6,
  },
  reallocSourceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  reallocSourceName: {
    fontSize: 13,
    fontWeight: '700',
  },
  reallocSourceAmount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
