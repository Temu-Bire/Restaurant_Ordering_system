import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, X } from "lucide-react";

import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import { useNotifications } from "../context/NotificationsContext";

const TYPE_TONE: Record<string, string> = {
  "order.placed": "bg-sky-500",
  "order.confirmed": "bg-emerald-500",
  "order.ready": "bg-amber-500",
  "order.completed": "bg-emerald-600",
  "order.cancelled": "bg-rose-500",
  "payment.succeeded": "bg-emerald-500",
  "payment.failed": "bg-rose-500",
  "payment.refunded": "bg-violet-500",
  "reservation.created": "bg-indigo-500",
  "reservation.cancelled": "bg-rose-500",
  "kitchen.ticket.created": "bg-orange-500",
  "kitchen.ticket.ready": "bg-amber-500",
  "identity.user.registered": "bg-teal-500",
};

export default function NotificationBell() {
  const { t } = useTranslation();
  const {
    items,
    unreadCount,
    loading,
    connected,
    toasts,
    markRead,
    markAllRead,
    dismissToast,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-label={t("notifications")}
        title={connected ? t("notificationsLive") : t("notifications")}
        onClick={() => setOpen((value) => !value)}
        className="relative flex size-9 items-center justify-center rounded-xl border border-border bg-surface text-muted transition-colors hover:text-foreground"
      >
        <Bell className="size-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
        <span
          aria-hidden
          className={`absolute bottom-1 right-1 size-1.5 rounded-full ${
            connected ? "bg-emerald-500" : "bg-stone-400"
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-border bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">{t("notifications")}</h3>
              <p className="text-[11px] text-muted">
                {unreadCount > 0
                  ? `${unreadCount} ${t("notificationsUnread")}`
                  : t("notificationsAllRead")}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/10"
              >
                <CheckCheck className="size-3.5" />
                {t("markAllRead")}
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-muted">{t("loading")}</div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-muted">
                {t("notificationsEmpty")}
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!item.read) void markRead(item.id);
                      }}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-secondary/60 ${
                        item.read ? "opacity-70" : ""
                      }`}
                    >
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          item.read
                            ? "bg-transparent"
                            : TYPE_TONE[item.type] ?? "bg-primary"
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold text-foreground">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                          {item.body}
                        </span>
                        <span className="mt-1 block text-[10px] uppercase tracking-wide text-muted">
                          {formatTimeAgo(item.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Live toast stack */}
      <div className="fixed bottom-20 right-4 z-[60] flex w-80 flex-col gap-2 md:bottom-6">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="flex items-start gap-2 rounded-xl border border-border bg-surface p-3 shadow-lg animate-in"
          >
            <Bell className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-foreground">{toast.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{toast.body}</p>
            </div>
            <button
              type="button"
              aria-label={t("close")}
              onClick={() => dismissToast(toast.id)}
              className="text-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
