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
  const { colors } = useAppTheme();
  const isOnline = useOfflineSyncStore((s) => s.isOnline);
  const isSyncing = useOfflineSyncStore((s) => s.isSyncing);
  const pendingCount = useOfflineSyncStore((s) => s.outbox.length);
  const conflictCount = useOfflineSyncStore((s) => s.openConflicts.length);

  if (isOnline && !isSyncing && pendingCount === 0 && conflictCount === 0) {
    return null;
  }

  if (conflictCount > 0) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        onPress={navigateToConflicts}
        style={[
          styles.banner,
          { backgroundColor: colors.error.main },
        ]}
      >
        <MaterialIcons name="call-split" size={16} color="#FFFFFF" />
        <Text style={styles.bannerText} numberOfLines={1}>
          {t('sync.banner.conflicts', { count: conflictCount })}
        </Text>
        <MaterialIcons name="chevron-right" size={18} color="#FFFFFF" />
      </TouchableOpacity>
    );
  }

  if (isSyncing) {
    return (
      <View
        style={[
          styles.banner,
          { backgroundColor: colors.info.main },
        ]}
      >
        <ActivityIndicator size="small" color="#FFFFFF" />
        <Text style={styles.bannerText}>{t('sync.banner.syncing')}</Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: isOnline ? colors.warning.dark : colors.text.primary },
      ]}
    >
      <MaterialIcons
        name={isOnline ? 'cloud-upload' : 'cloud-off'}
        size={15}
        color="#FFFFFF"
      />
      <Text style={styles.bannerText} numberOfLines={1}>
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
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  bannerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
