import { api } from 'src/api/client';
import { NotificationsListResponse } from 'src/types';

export interface ListNotificationsParams {
  page?: number;
  pageSize?: number;
}

export const listNotifications = async (
  params: ListNotificationsParams = { page: 0, pageSize: 30 }
): Promise<NotificationsListResponse> => {
  const res = await api.get<NotificationsListResponse>('/notifications', {
    params,
  });
  return res.data;
};

export const markAllNotificationsAsRead = async (): Promise<{
  updated: number;
}> => {
  const res = await api.patch<{ updated: number }>('/notifications/read-all');
  return res.data;
};

export const markNotificationAsRead = async (id: string): Promise<void> => {
  await api.patch(`/notifications/${id}/read`);
};

export const deleteNotification = async (id: string): Promise<void> => {
  await api.delete(`/notifications/${id}`);
};
