import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { navigateToConflicts } from 'src/navigation/navigationRef';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';

export interface UnsyncedBadgeProps {
  entityId?: string;
  compact?: boolean;
  testID?: string;
}

export const UnsyncedBadge: React.FC<UnsyncedBadgeProps> = ({
  entityId,
  compact = false,
  testID,
}) => {
  const { t } = useTranslation();
  const { colors, isDark } = useAppTheme();
  const status = useOfflineSyncStore((s) =>
    entityId ? s.entityStatusMap[entityId] : undefined
  );

  if (!status || status === 'synced') return null;

  const isConflict = status === 'conflict';
  const isSyncing = status === 'syncing';

  const bg = isConflict
    ? isDark
      ? 'rgba(255, 86, 48, 0.2)'
      : colors.error.lighter
    : isSyncing
      ? isDark
        ? 'rgba(0, 184, 217, 0.2)'
        : colors.info.lighter
      : isDark
        ? 'rgba(255, 171, 0, 0.2)'
        : colors.warning.lighter;
  const fg = isConflict
    ? isDark
      ? colors.error.light
      : colors.error.darker
    : isSyncing
      ? isDark
        ? colors.info.light
        : colors.info.darker
      : isDark
        ? colors.warning.light
        : colors.warning.darker;
  const iconName: keyof typeof MaterialIcons.glyphMap = isConflict
    ? 'call-split'
    : isSyncing
      ? 'sync'
      : 'cloud-off';
  const label = isConflict
    ? t('sync.badge.conflict')
    : isSyncing
      ? t('sync.badge.syncing')
      : t('sync.badge.unsynced');

  const content = (
    <View
      testID={testID || `unsynced-badge-${entityId}`}
      style={[
        styles.badge,
        compact && styles.badgeCompact,
        { backgroundColor: bg, borderColor: fg },
      ]}
    >
      <MaterialIcons name={iconName} size={compact ? 11 : 12} color={fg} />
      {!compact && (
        <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </View>
  );

  if (isConflict) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        onPress={navigateToConflicts}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return content;
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 0.5,
    alignSelf: 'flex-start',
  },
  badgeCompact: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  text: {
    fontSize: 10,
    fontWeight: '700',
  },
});
