import { api } from "../../../lib/apiClient";
import type { AppNotification, PaginatedNotifications } from "../types";

export async function getNotifications(params?: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}): Promise<PaginatedNotifications> {
  const query = new URLSearchParams();
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.unreadOnly) query.set("unreadOnly", "true");
  const qs = query.toString() ? `?${query.toString()}` : "";
  return api.notification.get<PaginatedNotifications>(`/notifications${qs}`);
}

export async function getUnreadNotificationCount(): Promise<number> {
  const res = await api.notification.get<{ unreadCount: number }>("/notifications/unread-count");
  return res.unreadCount;
}

export async function markNotificationAsRead(id: string): Promise<AppNotification> {
  return api.notification.patch<AppNotification>(`/notifications/${id}/read`);
}

export async function markAllNotificationsAsRead(): Promise<{ count: number }> {
  return api.notification.patch<{ count: number }>("/notifications/mark-all-read");
}

export async function deleteNotification(id: string): Promise<void> {
  await api.notification.delete(`/notifications/${id}`);
}