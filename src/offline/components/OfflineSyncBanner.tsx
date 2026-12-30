import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { navigateToConflicts } from 'src/navigation/navigationRef';
import { useOfflineSyncStore } from '../store/useOfflineSyncStore';

export const OfflineSyncBanner: React.FC = () => {
  const { t } = useTranslation();
  const { colors, isDark } = useAppTheme();
  const isOnline = useOfflineSyncStore((s) => s.isOnline);
  const isSyncing = useOfflineSyncStore((s) => s.isSyncing);
  const pendingCount = useOfflineSyncStore((s) => s.outbox.length);
  const conflictCount = useOfflineSyncStore((s) => s.openConflicts.length);

  if (isOnline && !isSyncing && pendingCount === 0 && conflictCount === 0) {
    return null;
  }

  if (conflictCount > 0) {
    const bg = isDark ? 'rgba(255, 86, 48, 0.22)' : colors.error.lighter;
    const borderColor = colors.error.main;
    const fg = isDark ? colors.error.light : colors.error.darker;

    return (
      <TouchableOpacity
        testID="offline-sync-banner"
        accessibilityRole="button"
        onPress={navigateToConflicts}
        style={[
          styles.banner,
          { backgroundColor: bg, borderBottomColor: borderColor },
        ]}
      >
        <MaterialIcons name="call-split" size={16} color={fg} />
        <Text style={[styles.bannerText, { color: fg }]} numberOfLines={1}>
          {t('sync.banner.conflicts', { count: conflictCount })}
        </Text>
        <MaterialIcons name="chevron-right" size={18} color={fg} />
      </TouchableOpacity>
    );
  }

  if (isSyncing) {
    const bg = isDark ? colors.background.neutral : colors.info.lighter;
    const borderColor = isDark ? colors.info.dark : colors.info.main;
    const fg = isDark ? colors.info.light : colors.info.darker;

    return (
      <View
        testID="offline-sync-banner"
        style={[
          styles.banner,
          { backgroundColor: bg, borderBottomColor: borderColor },
        ]}
      >
        <ActivityIndicator size="small" color={fg} />
        <Text style={[styles.bannerText, { color: fg }]}>
          {t('sync.banner.syncing')}
        </Text>
      </View>
    );
  }

  const bg = isDark ? colors.background.neutral : colors.warning.lighter;
  const borderColor = isDark ? colors.warning.dark : colors.warning.main;
  const fg = isDark ? colors.warning.light : colors.warning.darker;

  return (
    <View
      testID="offline-sync-banner"
      style={[
        styles.banner,
        { backgroundColor: bg, borderBottomColor: borderColor },
      ]}
    >
      <MaterialIcons
        name={isOnline ? 'cloud-upload' : 'cloud-off'}
        size={15}
        color={fg}
      />
      <Text style={[styles.bannerText, { color: fg }]} numberOfLines={1}>
        {!isOnline ? t('sync.banner.offline') : ''}
        {!isOnline && pendingCount > 0 ? ' • ' : ''}
        {pendingCount > 0
          ? t('sync.banner.pending', { count: pendingCount })
          : ''}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  bannerText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
