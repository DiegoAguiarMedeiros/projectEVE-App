import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from 'src/theme';
import { AppButton } from 'src/shared/ui';
import { NotificationItem } from 'src/types';
import { fDate, hexWithAlpha } from 'src/utils/format';
import {
  formatNotificationContent,
  getNotificationIconConfig,
} from 'src/features/notifications/utils/formatNotification';

export interface NotificationCardProps {
  item: NotificationItem;
  onPress: (item: NotificationItem) => void;
  onDelete: (id: string) => void;
  canRespondInvite?: boolean;
  inviteLoading?: boolean;
  onAcceptInvite?: () => void;
  onRejectInvite?: () => void;
}

export const NotificationCard: React.FC<NotificationCardProps> = ({
  item,
  onPress,
  onDelete,
  canRespondInvite = false,
  inviteLoading = false,
  onAcceptInvite,
  onRejectInvite,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { title, body } = formatNotificationContent(item, t);
  const iconCfg = getNotificationIconConfig(item.type, colors);

  return (
    <TouchableOpacity
      testID={`notification-card-${item.id}`}
      activeOpacity={0.75}
      onPress={() => onPress(item)}
      style={[
        styles.card,
        {
          backgroundColor: item.isRead
            ? colors.background.paper
            : hexWithAlpha(colors.primary.main, 0.08),
          borderColor: item.isRead
            ? colors.border
            : hexWithAlpha(colors.primary.main, 0.35),
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.avatar, { backgroundColor: iconCfg.bgColor }]}>
          <MaterialIcons
            name={iconCfg.iconName}
            size={20}
            color={iconCfg.iconColor}
          />
        </View>

        <View style={styles.content}>
          <View style={styles.titleRow}>
            {!item.isRead && (
              <View
                style={[
                  styles.unreadDot,
                  { backgroundColor: colors.primary.main },
                ]}
              />
            )}
            <Text
              numberOfLines={1}
              style={[
                styles.title,
                {
                  color: colors.text.primary,
                  fontWeight: item.isRead ? '700' : '800',
                },
              ]}
            >
              {title}
            </Text>
          </View>

          <Text style={[styles.body, { color: colors.text.secondary }]}>
            {body}
          </Text>

          <Text style={[styles.dateText, { color: colors.text.disabled }]}>
            {fDate(item.createdAt)}
          </Text>
        </View>

        <TouchableOpacity
          testID={`notification-delete-${item.id}`}
          onPress={() => onDelete(item.id)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.deleteBtn}
        >
          <MaterialIcons
            name="delete-outline"
            size={20}
            color={colors.text.disabled}
          />
        </TouchableOpacity>
      </View>

      {canRespondInvite && onAcceptInvite && onRejectInvite && (
        <View style={styles.inviteActions}>
          <AppButton
            testID={`notification-reject-invite-${item.id}`}
            title={t('groups.invitations.decline')}
            variant="outlined"
            color="error"
            loading={inviteLoading}
            onPress={onRejectInvite}
            style={styles.inviteBtn}
          />
          <AppButton
            testID={`notification-accept-invite-${item.id}`}
            title={t('groups.invitations.accept')}
            color="success"
            loading={inviteLoading}
            onPress={onAcceptInvite}
            style={styles.inviteBtn}
          />
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  title: {
    fontSize: 14,
    flex: 1,
  },
  body: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 6,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '600',
  },
  deleteBtn: {
    padding: 4,
  },
  inviteActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  inviteBtn: {
    flex: 1,
    height: 38,
  },
});
