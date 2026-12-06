import { io, Socket } from "socket.io-client";
import { getToken } from "./session";

let notificationSocket: Socket | null = null;

export function getNotificationSocket(): Socket | null {
  return notificationSocket;
}

export function connectNotificationSocket(): Socket {
  if (notificationSocket?.connected) {
    return notificationSocket;
  }

  const token = getToken();
  if (!token) {
    throw new Error("No authentication token available for notification socket");
  }

  const wsUrl =
    (import.meta.env.VITE_API_NOTIFICATION_URL as string)?.replace(/\/api\/?$/, "") ||
    "http://localhost:3019";

  notificationSocket = io(`${wsUrl}/notifications`, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnectionAttempts: 5,
    autoConnect: true,
  });

  notificationSocket.on("connect", () => {
    console.log("[Notifications] Connected to notification service");
  });

  notificationSocket.on("disconnect", (reason) => {
    console.log("[Notifications] Disconnected:", reason);
  });

  notificationSocket.on("connect_error", (error) => {
    console.error("[Notifications] Connection error:", error.message);
  });

  return notificationSocket;
}

export function disconnectNotificationSocket(): void {
  if (notificationSocket) {
    notificationSocket.disconnect();
    notificationSocket = null;
  }
}