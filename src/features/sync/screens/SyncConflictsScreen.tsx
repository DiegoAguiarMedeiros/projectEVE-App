import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { useToast } from 'src/components/Toast';
import { useOfflineSyncStore } from 'src/offline/store/useOfflineSyncStore';
import { ConflictResolution, SyncConflictDTO } from 'src/offline/types';
import * as syncService from '../api/syncService';

function formatValue(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function getAllDisplayFields(conflict: SyncConflictDTO): string[] {
  if (conflict.conflictingFields.length > 0) {
    return conflict.conflictingFields;
  }
  const keys = new Set<string>();
  const skip = new Set(['id', 'userId', 'version', 'entries', 'splits']);
  for (const src of [
    conflict.baseSnapshot,
    conflict.localSnapshot,
    conflict.remoteSnapshot,
  ]) {
    if (!src) continue;
    for (const k of Object.keys(src)) {
      if (!skip.has(k)) keys.add(k);
    }
  }
  return Array.from(keys);
}

export const SyncConflictsScreen: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const { t } = useTranslation();
  const { colors, isDark } = useAppTheme();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const conflicts = useOfflineSyncStore((s) => s.openConflicts);
  const removeConflict = useOfflineSyncStore((s) => s.removeConflict);

  const [activeIndex, setActiveIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [fieldChoices, setFieldChoices] = useState<
    Record<string, 'local' | 'remote'>
  >({});
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const activeConflict = useMemo(() => {
    if (conflicts.length === 0) return null;
    return conflicts[Math.min(activeIndex, conflicts.length - 1)] || conflicts[0];
  }, [conflicts, activeIndex]);

  useEffect(() => {
    if (!activeConflict) return;
    const initChoices: Record<string, 'local' | 'remote'> = {};
    const initCustom: Record<string, string> = {};
    for (const f of getAllDisplayFields(activeConflict)) {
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
        for (const f of getAllDisplayFields(activeConflict)) {
          if (f === 'amount' && customValues[f] !== undefined && customValues[f] !== '') {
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

  const fields = getAllDisplayFields(activeConflict);
  const entityTitle =
    activeConflict.localSnapshot?.description ||
    activeConflict.remoteSnapshot?.description ||
    activeConflict.localSnapshot?.name ||
    activeConflict.remoteSnapshot?.name ||
    t(`sync.entities.${activeConflict.entityType}`, activeConflict.entityType);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background.default },
      ]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header Summary */}
        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: isDark
                ? 'rgba(255, 86, 48, 0.16)'
                : colors.error.lighter,
              borderColor: colors.error.main,
            },
          ]}
        >
          <View style={styles.summaryHeader}>
            <MaterialIcons
              name="call-split"
              size={20}
              color={isDark ? colors.error.light : colors.error.darker}
            />
            <Text
              style={[
                styles.summaryTitle,
                { color: isDark ? colors.error.light : colors.error.darker },
              ]}
            >
              {t(`sync.entities.${activeConflict.entityType}`, activeConflict.entityType)}{' '}
              • {Math.min(activeIndex, conflicts.length - 1) + 1}/{conflicts.length}
            </Text>
          </View>
          <Text style={[styles.entityName, { color: colors.text.primary }]}>
            {entityTitle}
          </Text>
          <Text
            style={[
              styles.kindText,
              { color: isDark ? colors.error.light : colors.error.darker },
            ]}
          >
            {t(`sync.kinds.${activeConflict.conflictKind}`, activeConflict.conflictKind)}
            {activeConflict.errorCode ? ` — ${t(activeConflict.errorCode)}` : ''}
          </Text>
        </View>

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
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? colors.error.main
                        : colors.background.paper,
                      borderColor: selected ? colors.error.main : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: selected ? '#FFFFFF' : colors.text.primary,
                    }}
                  >
                    {idx + 1}. {t(`sync.entities.${c.entityType}`, c.entityType)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Git-style 3-way field diffs */}
        {fields.map((field) => {
          const baseVal = activeConflict.baseSnapshot?.[field];
          const localVal = activeConflict.localSnapshot?.[field];
          const remoteVal = activeConflict.remoteSnapshot?.[field];
          const isLocalSelected = fieldChoices[field] !== 'remote';
          const isBudgetField =
            activeConflict.conflictKind === 'DOMAIN_RULE' && field === 'amount';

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
              <Text style={[styles.fieldLabel, { color: colors.text.primary }]}>
                {t(`sync.fields.${field}`, field)}
              </Text>

              <Text style={[styles.baseLine, { color: colors.text.secondary }]}>
                {t('sync.conflicts.base_label')}: {formatValue(baseVal)}
              </Text>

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
                        : colors.warning.lighter
                      : colors.background.default,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.branchMarker,
                    { color: isDark ? colors.warning.light : colors.warning.darker },
                  ]}
                >
                  {'<<<<<<< '}
                  {t('sync.conflicts.ours_label')}
                </Text>
                <Text style={[styles.branchValue, { color: colors.text.primary }]}>
                  {formatValue(localVal)}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                accessibilityRole="radio"
                accessibilityState={{ checked: !isLocalSelected }}
                onPress={() =>
                  setFieldChoices((prev) => ({ ...prev, [field]: 'remote' }))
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
                        : colors.info.lighter
                      : colors.background.default,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.branchMarker,
                    { color: isDark ? colors.info.light : colors.info.darker },
                  ]}
                >
                  {'>>>>>>> '}
                  {t('sync.conflicts.theirs_label')}
                </Text>
                <Text style={[styles.branchValue, { color: colors.text.primary }]}>
                  {formatValue(remoteVal)}
                </Text>
              </TouchableOpacity>

              {isBudgetField && (
                <View style={styles.customAmountWrap}>
                  <Text style={[styles.customLabel, { color: colors.text.secondary }]}>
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
      </ScrollView>

      {/* Resolution Footer */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.background.paper,
            borderTopColor: colors.border,
          },
        ]}
      >
        {submitting ? (
          <ActivityIndicator size="small" color={colors.primary.main} />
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
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: isDark ? colors.info.light : colors.info.dark },
                  ]}
                >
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
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: isDark ? colors.warning.light : colors.warning.dark },
                  ]}
                >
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
                {t('sync.conflicts.apply_merge')}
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
    gap: 12,
    paddingBottom: 24,
  },
  summaryCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  summaryTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  entityName: {
    fontSize: 17,
    fontWeight: '800',
  },
  kindText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  diffCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  baseLine: {
    fontSize: 11,
    fontFamily: 'monospace',
  },
  branchBox: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    gap: 2,
  },
  branchMarker: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  branchValue: {
    fontSize: 14,
    fontWeight: '700',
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
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    padding: 14,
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
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
