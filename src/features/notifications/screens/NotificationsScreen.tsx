import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { useSelectedMonthYearStore } from 'src/store/useSelectedMonthYearStore';
import {
  useDeleteNotification,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from 'src/features/notifications/api/useNotificationsApi';
import {
  useGroupInvitations,
  useRespondGroupInvitation,
} from 'src/features/groups/api/useGroupsApi';
import { NotificationCard } from 'src/features/notifications/components/NotificationCard';
import { Month, NotificationItem } from 'src/types';

export const NotificationsScreen: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { setMonth, setYear } = useSelectedMonthYearStore();

  const { data, isLoading } = useNotifications(0, 50);
  const { data: invitations = [] } = useGroupInvitations();
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();
  const deleteMutation = useDeleteNotification();
  const respondInvitationMutation = useRespondGroupInvitation();

  const items = data?.items ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const findPendingMemberId = (item: NotificationItem): string | null => {
    if (item.type !== 'group_invite') return null;
    const metaMemberId = item.metadata?.memberId;
    const metaGroupId = item.metadata?.groupId;
    const matched = invitations.find(
      (inv) =>
        (metaMemberId && inv.id === metaMemberId) ||
        (metaGroupId && inv.groupId === metaGroupId)
    );
    return matched ? matched.id : null;
  };

  const handlePressNotification = (item: NotificationItem) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }

    if (item.type === 'group_transfer_received') {
      const targetMonth = Number(item.metadata?.month);
      const targetYear = Number(item.metadata?.year);
      if (targetMonth >= 1 && targetMonth <= 12 && targetYear >= 2000) {
        setMonth(targetMonth as Month);
        setYear(targetYear);
      }
      navigation.navigate('MainTabs', { screen: 'IncomesTab' });
      return;
    }

    navigation.navigate('MainTabs', {
      screen: 'GroupsTab',
      params: item.metadata?.groupId
        ? { groupId: item.metadata.groupId }
        : undefined,
    });
  };

  const handleRespondInvite = async (
    item: NotificationItem,
    memberId: string,
    accept: boolean
  ) => {
    try {
      await respondInvitationMutation.mutateAsync({ memberId, accept });
      if (!item.isRead) {
        markReadMutation.mutate(item.id);
      }
      if (accept) {
        navigation.navigate('MainTabs', {
          screen: 'GroupsTab',
          params: item.metadata?.groupId
            ? { groupId: item.metadata.groupId }
            : undefined,
        });
      }
    } catch {
      // handled by mutation onError toast
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background.default },
      ]}
    >
      <View
        style={[
          styles.topBanner,
          {
            backgroundColor: colors.background.paper,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.unreadRow}>
          <MaterialIcons
            name="notifications-active"
            size={18}
            color={
              unreadCount > 0 ? colors.primary.main : colors.text.secondary
            }
          />
          <Text style={[styles.unreadText, { color: colors.text.primary }]}>
            {unreadCount > 0
              ? t('notifications_panel.unread_count', { count: unreadCount })
              : t('notifications_panel.all_caught_up')}
          </Text>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            testID="mark-all-notifications-read-btn"
            disabled={markAllReadMutation.isPending}
            onPress={() => markAllReadMutation.mutate()}
            style={styles.markAllBtn}
          >
            <MaterialIcons
              name="done-all"
              size={16}
              color={colors.primary.main}
            />
            <Text
              style={[styles.markAllText, { color: colors.primary.main }]}
            >
              {t('notifications_panel.mark_all_read')}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary.main} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.centerBox}>
          <MaterialIcons
            name="notifications-none"
            size={54}
            color={colors.text.disabled}
          />
          <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>
            {t('notifications_panel.empty_title')}
          </Text>
          <Text style={[styles.emptyDesc, { color: colors.text.secondary }]}>
            {t('notifications_panel.empty')}
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 24 + insets.bottom },
          ]}
        >
          {items.map((item) => {
            const pendingMemberId = findPendingMemberId(item);
            return (
              <NotificationCard
                key={item.id}
                item={item}
                onPress={handlePressNotification}
                onDelete={(id) => deleteMutation.mutate(id)}
                canRespondInvite={!!pendingMemberId}
                inviteLoading={respondInvitationMutation.isPending}
                onAcceptInvite={
                  pendingMemberId
                    ? () => handleRespondInvite(item, pendingMemberId, true)
                    : undefined
                }
                onRejectInvite={
                  pendingMemberId
                    ? () => handleRespondInvite(item, pendingMemberId, false)
                    : undefined
                }
              />
            );
          })}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 8,
  },
  unreadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  unreadText: {
    fontSize: 13,
    fontWeight: '700',
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
