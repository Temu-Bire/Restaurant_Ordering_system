import { useState, useEffect, useCallback } from "react";
import { Bell, Clock, CheckCircle2, Mail, Trash2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import EmptyState from "../../../shared/components/ui/EmptyState";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import StatCard from "../../../shared/components/ui/StatCard";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";
import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  getUnreadNotificationCount,
} from "../api/notificationsApi";
import type { AppNotification, NotificationType } from "../types";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";

const TYPE_LABEL: Record<string, string> = {
  ORDER_CONFIRMATION: "Order Confirmation",
  ORDER_STATUS_UPDATE: "Order Status Update",
  ORDER_CANCELLED: "Order Cancelled",
  NEW_ORDER: "New Order",
  PAYMENT_SUCCESS: "Payment Success",
  PAYMENT_FAILURE: "Payment Failure",
  PAYMENT_ISSUE: "Payment Issue",
  NEW_USER: "New User",
  SYSTEM_EVENT: "System Event",
};

const TYPE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  ORDER_CONFIRMATION: CheckCircle2,
  ORDER_STATUS_UPDATE: Bell,
  ORDER_CANCELLED: Trash2,
  NEW_ORDER: Mail,
  PAYMENT_SUCCESS: CheckCircle2,
  PAYMENT_FAILURE: Trash2,
  PAYMENT_ISSUE: Bell,
  NEW_USER: Mail,
  SYSTEM_EVENT: Bell,
};

type Filter = "all" | "unread" | "read";

export default function NotificationsPage() {
  const { t } = useTranslation();
  const [list, setList] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [unreadCount, setUnreadCount] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  async function fetchData() {
    try {
      const [notifications, count] = await Promise.all([
        getNotifications(),
        getUnreadNotificationCount(),
      ]);
      setList(notifications);
      setUnreadCount(count);
    } catch (err) {
      setErrorMessage("Failed to load notifications");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchData();
  }, []);

  const visible = list.filter((n) => {
    if (filter === "unread") return !n.isRead;
    if (filter === "read") return n.isRead;
    return true;
  });

  async function handleMarkAsRead(id: string) {
    try {
      const updated = await markNotificationAsRead(id);
      setList((prev) => prev.map((n) => (n.id === id ? updated : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setErrorMessage("Failed to mark as read");
      console.error(err);
    }
  }

  async function handleMarkAllAsRead() {
    try {
      await markAllNotificationsAsRead();
      setList((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setErrorMessage("Failed to mark all as read");
      console.error(err);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteNotification(id);
      setList((prev) => prev.filter((n) => n.id !== id));
      setDeletingId(null);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMessage("Failed to delete notification");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  }

  const columns: Column<AppNotification>[] = [
    {
      header: t("notificationsTitle"),
      cell: (n) => (
        <div className="flex items-center gap-2">
          <div
            className={`size-2 rounded-full ${
              n.isRead ? "bg-muted" : "bg-primary"
            }`}
          />
          <span className="font-semibold text-foreground">{n.title}</span>
        </div>
      ),
    },
    {
      header: t("message"),
      cell: (n) => (
        <p className="text-[12px] text-muted leading-none">{n.message}</p>
      ),
    },
    {
      header: "Type",
      cell: (n) => {
        const Icon = TYPE_ICON[n.type] ?? Bell;
        return (
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-foreground">
            <Icon className="size-3.5" />
            {TYPE_LABEL[n.type] ?? n.type}
          </span>
        );
      },
    },
    {
      header: t("status"),
      cell: (n) => (
        <Badge
          variant={n.isRead ? "read" : "unread"}
          className="text-[11px] font-bold capitalize"
        >
          {n.isRead ? t("statusRead") : t("statusUnread")}
        </Badge>
      ),
    },
    {
      header: t("time"),
      cell: (n) => (
        <span className="text-[12px] text-muted font-mono">
          {formatTimeAgo(n.createdAt)}
        </span>
      ),
    },
    {
      header: t("actions"),
      className: "text-right",
      cell: (n) => (
        <div className="flex items-center justify-end gap-1.5">
          {!n.isRead && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleMarkAsRead(n.id)}
            >
              {t("markRead")}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmDeleteId(n.id)}
            disabled={deletingId === n.id}
          >
            {t("delete")}
          </Button>
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="py-10 text-center text-muted">{t("loading")}</div>
    );
  }

  return (
    <>
      <PageHeader
        title={t("notificationsTitle")}
        description={t("notificationsDesc")}
      />

      {errorMessage && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <Bell className="size-4 shrink-0" />
            {errorMessage}
          </span>
          <button
            onClick={() => setErrorMessage("")}
            className="hover:opacity-75"
            aria-label="Dismiss error"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label={t("totalNotifications")}
          value={list.length}
          icon={<Bell className="size-6" />}
          tone="primary"
        />
        <StatCard
          label={t("unreadNotifications")}
          value={unreadCount}
          icon={<Mail className="size-6" />}
          tone={unreadCount > 0 ? "info" : "success"}
          trend={
            unreadCount > 0
              ? { value: `${unreadCount} new`, positive: false }
              : { value: "All caught up", positive: true }
          }
        />
        <StatCard
          label={t("readNotifications")}
          value={list.filter((n) => n.isRead).length}
          icon={<CheckCircle2 className="size-6" />}
          tone="success"
        />
      </div>

      <div className="mb-5">
        <FilterTabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: "all", label: t("all"), count: list.length },
            { value: "unread", label: t("unread"), count: unreadCount },
            {
              value: "read",
              label: t("read"),
              count: list.filter((n) => n.isRead).length,
            },
          ]}
        />
      </div>

      {unreadCount > 0 && filter !== "read" && (
        <Button
          size="sm"
          variant="outline"
          onClick={handleMarkAllAsRead}
          className="mb-5"
        >
          {t("markAllRead")}
        </Button>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<Clock className="size-6" />}
          title={t("noNotifications")}
          message={
            filter === "unread"
              ? t("noUnreadNotifications")
              : filter === "read"
                ? t("noReadNotifications")
                : t("noNotificationsFound")
          }
        />
      ) : (
        <Card className="rounded-2xl shadow-xs overflow-hidden">
          <DataTable
            columns={columns}
            data={visible}
            getRowKey={(n) => n.id}
            emptyMessage={t("empty")}
          />
        </Card>
      )}

      {confirmDeleteId && (
        <ConfirmDialog
          title={t("deleteNotification")}
          message={t("deleteNotificationConfirm")}
          onConfirm={() => {
            const id = confirmDeleteId;
            setConfirmDeleteId(null);
            void handleDelete(id);
          }}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </>
  );
}
