import { MaterialIcons } from '@expo/vector-icons';
import { AppTheme } from 'src/theme';
import { NotificationItem, NotificationType } from 'src/types';
import { fCurrency, translateTransactionDescription } from 'src/utils/format';

export interface FormattedNotification {
  title: string;
  body: string;
}

export function formatNotificationContent(
  item: NotificationItem,
  t: (key: string, options?: Record<string, unknown>) => string
): FormattedNotification {
  const translatedTitle = item.title ? t(item.title) : '';
  const parts = (item.message || '').split('|');

  switch (item.type) {
    case 'group_invite': {
      const inviterName = parts[0] || item.metadata?.inviterName || '';
      const groupName = parts[1] || item.metadata?.groupName || '';
      return {
        title: translatedTitle || t('groups.notifications.invite_title'),
        body: t('notifications_panel.messages.group_invite', {
          inviterName,
          groupName,
        }),
      };
    }
    case 'group_invite_accepted': {
      const responderName = parts[0] || item.metadata?.responderName || '';
      const groupName = parts[1] || item.metadata?.groupName || '';
      return {
        title:
          translatedTitle || t('groups.notifications.invite_accepted_title'),
        body: t('notifications_panel.messages.group_invite_accepted', {
          responderName,
          groupName,
        }),
      };
    }
    case 'group_invite_rejected': {
      const responderName = parts[0] || item.metadata?.responderName || '';
      const groupName = parts[1] || item.metadata?.groupName || '';
      return {
        title:
          translatedTitle || t('groups.notifications.invite_rejected_title'),
        body: t('notifications_panel.messages.group_invite_rejected', {
          responderName,
          groupName,
        }),
      };
    }
    case 'item_shared': {
      const senderName = parts[0] || item.metadata?.senderName || '';
      const rawType = parts[1] || item.metadata?.resourceType || 'envelope';
      const rawLabel = parts[2] || item.metadata?.resourceLabel || '';
      const groupName = parts[3] || item.metadata?.groupName || '';
      const resourceType = t(`groups.resource_types.${rawType}`);
      const resourceLabel =
        rawType === 'envelope'
          ? t(rawLabel)
          : translateTransactionDescription(
              t,
              rawLabel,
              rawLabel.includes('|')
            );
      return {
        title: translatedTitle || t('groups.notifications.item_shared_title'),
        body: t('notifications_panel.messages.item_shared', {
          senderName,
          resourceType,
          resourceLabel,
          groupName,
        }),
      };
    }
    case 'group_transfer_received': {
      const senderName = parts[0] || item.metadata?.senderName || '';
      const rawAmount = parts[1] ?? item.metadata?.amount ?? 0;
      const groupName = parts[2] || item.metadata?.groupName || '';
      const formattedAmount = fCurrency(rawAmount) || String(rawAmount);
      return {
        title:
          translatedTitle || t('groups.notifications.transfer_received_title'),
        body: t('notifications_panel.messages.group_transfer_received', {
          senderName,
          amount: formattedAmount,
          groupName,
        }),
      };
    }
    case 'bill_split_received': {
      const ownerName = parts[0] || item.metadata?.ownerName || '';
      const description = parts[1] || item.metadata?.description || '';
      const rawAmount = parts[2] ?? item.metadata?.amount ?? 0;
      const envName = parts[3] || '';
      return {
        title:
          translatedTitle || t('groups.notifications.bill_split_received_title'),
        body: t('notifications_panel.messages.bill_split_received', {
          ownerName,
          description,
          amount: fCurrency(rawAmount) || String(rawAmount),
          envelope: envName ? t(envName) : '',
        }),
      };
    }
    case 'bill_split_paid': {
      const participantName = parts[0] || item.metadata?.participantName || '';
      const description = parts[1] || item.metadata?.description || '';
      const rawAmount = parts[2] ?? item.metadata?.amount ?? 0;
      return {
        title:
          translatedTitle || t('groups.notifications.bill_split_paid_title'),
        body: t('notifications_panel.messages.bill_split_paid', {
          participantName,
          description,
          amount: fCurrency(rawAmount) || String(rawAmount),
        }),
      };
    }
    default:
      return {
        title: translatedTitle,
        body: item.message,
      };
  }
}

export function getNotificationIconConfig(
  type: NotificationType,
  colors: AppTheme['colors']
): {
  iconName: keyof typeof MaterialIcons.glyphMap;
  bgColor: string;
  iconColor: string;
} {
  switch (type) {
    case 'group_invite':
      return {
        iconName: 'group-add',
        bgColor: colors.primary.lighter,
        iconColor: colors.primary.main,
      };
    case 'group_invite_accepted':
      return {
        iconName: 'check-circle',
        bgColor: colors.success.lighter,
        iconColor: colors.success.main,
      };
    case 'group_invite_rejected':
      return {
        iconName: 'cancel',
        bgColor: colors.error.lighter,
        iconColor: colors.error.main,
      };
    case 'item_shared':
      return {
        iconName: 'folder-shared',
        bgColor: colors.info.lighter,
        iconColor: colors.info.dark,
      };
    case 'group_transfer_received':
      return {
        iconName: 'payments',
        bgColor: colors.success.lighter,
        iconColor: colors.success.main,
      };
    case 'bill_split_received':
      return {
        iconName: 'call-split',
        bgColor: colors.info.lighter,
        iconColor: colors.info.dark,
      };
    case 'bill_split_paid':
      return {
        iconName: 'check-circle',
        bgColor: colors.success.lighter,
        iconColor: colors.success.main,
      };
    default:
      return {
        iconName: 'notifications',
        bgColor: colors.primary.lighter,
        iconColor: colors.primary.main,
      };
  }
}
