import { api } from "../../../lib/apiClient";
import type { NotificationList } from "../types";

export async function listNotifications(
  params: { page?: number; limit?: number; unreadOnly?: boolean } = {}
): Promise<NotificationList> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.unreadOnly) query.set("unreadOnly", "true");
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return api.notification.get<NotificationList>(`/notifications${suffix}`);
}

export async function getUnreadCount(): Promise<{ unreadCount: number }> {
  return api.notification.get<{ unreadCount: number }>("/notifications/unread-count");
}

export async function markNotificationRead(id: string): Promise<{ updated: number }> {
  return api.notification.patch<{ updated: number }>(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<{ updated: number }> {
  return api.notification.patch<{ updated: number }>("/notifications/read-all");
}
