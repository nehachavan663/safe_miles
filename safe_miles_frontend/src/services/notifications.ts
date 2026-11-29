import { api } from './api'
import type { AppNotification } from '../types'

export async function fetchNotifications(): Promise<AppNotification[]> {
  const response = await api.get<AppNotification[]>('/notifications')
  return response.data
}

export async function markNotificationRead(
  notificationId: string,
): Promise<AppNotification> {
  const response = await api.post<AppNotification>(
    `/notifications/${notificationId}/read`,
  )
  return response.data
}

export async function markAllNotificationsRead(): Promise<AppNotification[]> {
  const response = await api.post<AppNotification[]>('/notifications/read-all')
  return response.data
}
