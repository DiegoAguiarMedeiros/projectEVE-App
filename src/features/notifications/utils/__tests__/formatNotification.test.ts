import { formatNotificationContent } from '../formatNotification';
import { translateTransactionDescription } from 'src/utils/format';
import { NotificationItem } from 'src/types';

const mockT = (key: string, opts?: Record<string, unknown>) => {
  if (key === 'group.transfer.sent_to') {
    return `Transferência p/ ${opts?.name}`;
  }
  if (key === 'groups.resource_types.envelope') {
    return 'Envelope';
  }
  if (key === 'housing') {
    return 'Habitação';
  }
  if (key === 'notifications_panel.messages.item_shared') {
    return `${opts?.senderName} compartilhou ${opts?.resourceType} "${opts?.resourceLabel}" em "${opts?.groupName}".`;
  }
  if (key === 'notifications_panel.messages.group_invite') {
    return `${opts?.inviterName} convidou você para "${opts?.groupName}".`;
  }
  return key;
};

describe('formatNotificationContent & translateTransactionDescription', () => {
  it('translates group transfer sent_to description with recipient name', () => {
    expect(
      translateTransactionDescription(mockT, 'group.transfer.sent_to|Bruno', true)
    ).toBe('Transferência p/ Bruno');
  });

  it('formats item_shared notification content cleanly', () => {
    const item: NotificationItem = {
      id: 'n-1',
      userId: 'u-2',
      type: 'item_shared',
      title: 'groups.notifications.item_shared_title',
      message: 'Alice|envelope|housing|Família',
      isRead: false,
      createdAt: '2026-12-13T10:00:00.000Z',
    };
    const formatted = formatNotificationContent(item, mockT);
    expect(formatted.body).toBe(
      'Alice compartilhou Envelope "Habitação" em "Família".'
    );
  });

  it('formats group_invite notification content cleanly', () => {
    const item: NotificationItem = {
      id: 'n-2',
      userId: 'u-2',
      type: 'group_invite',
      title: 'groups.notifications.invite_title',
      message: 'Alice|Família',
      isRead: false,
      createdAt: '2026-12-13T10:00:00.000Z',
    };
    const formatted = formatNotificationContent(item, mockT);
    expect(formatted.body).toBe('Alice convidou você para "Família".');
  });
});
