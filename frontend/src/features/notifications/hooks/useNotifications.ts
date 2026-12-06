import { useEffect, useState, useCallback, useRef } from "react";
import { connectNotificationSocket, disconnectNotificationSocket } from "../../../lib/notificationSocket";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../api/notificationsApi";
import type { AppNotification } from "../types";

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const socketRef = useRef<ReturnType<typeof connectNotificationSocket> | null>(null);
  const initializedRef = useRef(false);

  const fetchUnread = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      // Ignore background count failure
    }
  }, []);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getNotifications({ page: 1, limit: 20 });
      setNotifications(res.items);
      setUnreadCount(res.items.filter((n) => !n.isRead).length);
    } catch (err) {
      console.error("Failed to fetch notifications", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchList();
    void fetchUnread();

    if (initializedRef.current) return;
    initializedRef.current = true;

    try {
      const socket = connectNotificationSocket();
      socketRef.current = socket;

      socket.on("notification:new", (newNotif: AppNotification) => {
        setNotifications((prev) => [newNotif, ...prev]);
        setUnreadCount((prev) => prev + 1);
      });
    } catch (err) {
      console.warn("[Notifications] Could not connect socket:", err);
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.off("notification:new");
      }
    };
  }, [fetchList, fetchUnread]);

  const handleMarkAsRead = useCallback(async (id: string) => {
    try {
      await markNotificationAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error("Failed to mark notification as read", err);
    }
  }, []);

  const handleMarkAllAsRead = useCallback(async () => {
    try {
      await markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error("Failed to mark all notifications as read", err);
    }
  }, []);

  return {
    notifications,
    unreadCount,
    loading,
    refresh: fetchList,
    markAsRead: handleMarkAsRead,
    markAllAsRead: handleMarkAllAsRead,
  };
}

export function useNotificationSocket() {
  return {
    connect: connectNotificationSocket,
    disconnect: disconnectNotificationSocket,
  };
}