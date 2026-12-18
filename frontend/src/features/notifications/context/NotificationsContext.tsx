import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { io, type Socket } from "socket.io-client";

import { gatewayUrl } from "../../../lib/apiClient";
import { getToken } from "../../../lib/session";
import { useAuth } from "../../auth/hooks/useAuth";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../api/notificationsApi";
import type { NotificationItem } from "../types";

export interface NotificationToast {
  id: string;
  title: string;
  body: string;
}

interface NotificationsContextType {
  items: NotificationItem[];
  unreadCount: number;
  /** Increments on every live socket notification; pages can watch this to refetch. */
  eventCounter: number;
  loading: boolean;
  connected: boolean;
  toasts: NotificationToast[];
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissToast: (id: string) => void;
}

const NotificationsContext = createContext<NotificationsContextType | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [eventCounter, setEventCounter] = useState(0);
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const pushToast = useCallback(
    (notification: NotificationItem) => {
      setToasts((current) => [
        ...current.filter((toast) => toast.id !== notification.id),
        { id: notification.id, title: notification.title, body: notification.body },
      ]);
      timers.current[notification.id] = setTimeout(
        () => dismissToast(notification.id),
        7000
      );
    },
    [dismissToast]
  );

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [list, count] = await Promise.all([
        listNotifications({ limit: 20 }),
        getUnreadCount(),
      ]);
      setItems(list.items);
      setUnreadCount(count.unreadCount);
    } catch {
      // Notifications are best-effort; never break the page.
    } finally {
      setLoading(false);
    }
  }, [user]);

  const markRead = useCallback(async (id: string) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, read: true, readAt: new Date().toISOString() } : item
      )
    );
    setUnreadCount((count) => Math.max(0, count - 1));
    try {
      await markNotificationRead(id);
    } catch {
      // ignore
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((current) =>
      current.map((item) => ({
        ...item,
        read: true,
        readAt: item.readAt ?? new Date().toISOString(),
      }))
    );
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch {
      // ignore
    }
  }, []);

  // Load the inbox whenever the signed-in user changes.
  useEffect(() => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    void refresh();
  }, [user, refresh]);

  // Connect Socket.IO through the gateway whenever a token is available.
  useEffect(() => {
    const token = getToken();
    if (!user || !token) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      return;
    }

    let disposed = false;
    const socket = io(`${gatewayUrl}/notifications`, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      // React StrictMode mounts/unmounts effects in dev before the handshake
      // completes; disconnect cleanly once connected instead of aborting the
      // socket mid-handshake (which logs a browser WebSocket warning).
      if (disposed) {
        socket.disconnect();
        return;
      }
      setConnected(true);
    });
    socket.on("disconnect", () => {
      if (!disposed) setConnected(false);
    });
    socket.on("connect_error", () => {
      if (!disposed) setConnected(false);
    });

    socket.on("notification", (payload: NotificationItem) => {
      if (disposed) return;
      const item: NotificationItem = {
        ...payload,
        read: payload.read ?? false,
        readAt: payload.readAt ?? null,
      };
      setItems((current) => {
        if (current.some((existing) => existing.id === item.id)) return current;
        return [item, ...current].slice(0, 50);
      });
      setUnreadCount((count) => count + 1);
      setEventCounter((count) => count + 1);
      pushToast(item);
    });

    return () => {
      disposed = true;
      if (socket.connected) {
        socket.disconnect();
      } else {
        const timer = setTimeout(() => socket.disconnect(), 1500);
        socket.once("connect", () => {
          clearTimeout(timer);
          socket.disconnect();
        });
      }
      if (socketRef.current === socket) socketRef.current = null;
      setConnected(false);
    };
  }, [user, pushToast]);

  useEffect(
    () => () => {
      Object.values(timers.current).forEach(clearTimeout);
      timers.current = {};
    },
    []
  );

  return (
    <NotificationsContext.Provider
      value={{
        items,
        unreadCount,
        eventCounter,
        loading,
        connected,
        toasts,
        refresh,
        markRead,
        markAllRead,
        dismissToast,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotifications must be used inside NotificationsProvider");
  }
  return context;
}
