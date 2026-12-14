import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Flame,
  Package,
  Play,
  Timer,
  Utensils,
  X,
  Zap,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import {
  completeTicket,
  listTickets,
  startTicket,
  type KitchenTicket,
  type TicketStatus,
} from "../../kitchen/api/kitchenApi";
import { useNotifications } from "../../notifications/context/NotificationsContext";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import { PATHS } from "../../../app/paths";

type QueueFilter = "all" | TicketStatus;

function isToday(iso: string | null): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export default function ChefDashboardPage() {
  const { t } = useTranslation();
  const { eventCounter } = useNotifications();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filterStatus, setFilterStatus] = useState<QueueFilter>("all");
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const firstEventRef = useRef(true);

  const loadDashboard = useCallback(async () => {
    try {
      const [dashboard, ticketList] = await Promise.all([
        getStaffDashboard(),
        listTickets({ limit: 100 }),
      ]);
      setLoadError("");
      setData(dashboard);
      setTickets(ticketList.filter((ticket) => ticket.status !== "CANCELLED"));
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load dashboard");
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const interval = setInterval(() => void loadDashboard(), 15000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  useEffect(() => {
    if (firstEventRef.current) {
      firstEventRef.current = false;
      return;
    }
    if (eventCounter > 0) void loadDashboard();
  }, [eventCounter, loadDashboard]);

  const today = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  async function runTicketAction(ticketId: string, action: () => Promise<unknown>) {
    setBusyTicketId(ticketId);
    setActionError("");
    try {
      await action();
      await loadDashboard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update the ticket");
    } finally {
      setBusyTicketId(null);
    }
  }

  const stats = useMemo(() => {
    const pending = tickets.filter((x) => x.status === "PENDING").length;
    const preparing = tickets.filter((x) => x.status === "IN_PROGRESS").length;
    const ready = tickets.filter((x) => x.status === "READY").length;
    const finishedToday = tickets.filter(
      (x) =>
        (x.status === "READY" || x.status === "SERVED") && isToday(x.completedAt),
    );
    const prepMinutes = finishedToday
      .map((x) => {
        const start = new Date(x.startedAt ?? x.createdAt).getTime();
        const end = x.completedAt ? new Date(x.completedAt).getTime() : NaN;
        return Number.isFinite(end) ? (end - start) / 60000 : NaN;
      })
      .filter((value) => Number.isFinite(value) && value >= 0);
    const avgPrepMinutes =
      prepMinutes.length > 0
        ? Math.round((prepMinutes.reduce((a, b) => a + b, 0) / prepMinutes.length) * 10) / 10
        : null;

    return { pending, preparing, ready, readyToday: finishedToday.length, avgPrepMinutes };
  }, [tickets]);

  const queueTickets = useMemo(() => {
    const open = tickets
      .filter(
        (ticket) =>
          ticket.status === "PENDING" ||
          ticket.status === "IN_PROGRESS" ||
          ticket.status === "READY",
      )
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const filtered =
      filterStatus === "all" ? open : open.filter((ticket) => ticket.status === filterStatus);
    return filtered.slice(0, 6);
  }, [tickets, filterStatus]);

  if (!data) {
    if (loadError) {
      return (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm font-semibold text-rose-500">Failed to load dashboard: {loadError}</p>
          <Button size="sm" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </div>
      );
    }
    return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  }

  const stockAlerts = data.stockAlerts ?? { lowStock: [], outOfStock: [] };

  const statusFilters: Array<{ value: QueueFilter; label: string; count: number }> = [
    { value: "all", label: "All Tickets", count: queueTickets.length },
    {
      value: "PENDING",
      label: "New",
      count: tickets.filter((x) => x.status === "PENDING").length,
    },
    {
      value: "IN_PROGRESS",
      label: "Preparing",
      count: tickets.filter((x) => x.status === "IN_PROGRESS").length,
    },
    {
      value: "READY",
      label: "Ready",
      count: tickets.filter((x) => x.status === "READY").length,
    },
  ];

  return (
    <>
      <PageHeader
        title="Kitchen Dashboard"
        description={`Live ticket management & prep queue · ${today}`}
      />

      {(stockAlerts.outOfStock.length > 0 || stockAlerts.lowStock.length > 0) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-bold">Kitchen Supply Notice: </span>
              {stockAlerts.outOfStock.length > 0 && (
                <span className="font-bold text-rose-600">
                  {stockAlerts.outOfStock.map((i) => i.name).join(", ")} OUT OF STOCK.{" "}
                </span>
              )}
              {stockAlerts.lowStock.length > 0 && (
                <span>Low: {stockAlerts.lowStock.map((i) => i.name).join(", ")}.</span>
              )}
            </div>
          </div>
          <Link to={PATHS.chef.inventory} className="text-xs font-bold underline">
            Record Receiving / Stock →
          </Link>
        </div>
      )}

      {actionError && (
        <p className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          {actionError}
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="New Tickets" value={stats.pending} tone="primary" icon={<Zap className="size-5" />} />
        <StatCard
          label="In Preparation"
          value={stats.preparing}
          tone="purple"
          icon={<Flame className="size-5" />}
        />
        <StatCard
          label="Ready for Handover"
          value={stats.ready}
          tone="info"
          icon={<CheckCircle2 className="size-5" />}
        />
        <StatCard
          label="Completed Today"
          value={stats.readyToday}
          tone="success"
          icon={<Utensils className="size-5" />}
        />
        <StatCard
          label="Avg Prep Time"
          value={stats.avgPrepMinutes == null ? "—" : `${stats.avgPrepMinutes} min`}
          tone="primary"
          icon={<Timer className="size-5" />}
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {statusFilters.map((filter) => (
          <button
            key={filter.value}
            onClick={() => setFilterStatus(filter.value)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              filterStatus === filter.value
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-surface-secondary text-foreground hover:bg-surface-secondary/80"
            }`}
          >
            <span>{filter.label}</span>
            <span className="flex size-4 items-center justify-center rounded-full bg-primary/20 text-[10px] font-bold text-primary">
              {filter.count}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-6">
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">Kitchen Ticket Queue</h2>
            <Link to={PATHS.chef.tickets} className="text-xs font-semibold text-primary hover:underline">
              Full Ticket View →
            </Link>
          </div>

          <div className="space-y-3">
            {queueTickets.length === 0 ? (
              <Card className="rounded-2xl py-12 text-center text-sm text-muted">
                No kitchen tickets at the moment.
              </Card>
            ) : (
              queueTickets.map((ticket) => (
                <Card
                  key={ticket.id}
                  className="rounded-xl border-l-4 border-primary shadow-xs transition-all hover:shadow-sm"
                >
                  <div className="p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-bold text-foreground">
                          #{ticket.orderNumber}
                        </span>
                        <Badge
                          variant={
                            ticket.status === "IN_PROGRESS"
                              ? "preparing"
                              : ticket.status === "READY"
                                ? "ready"
                                : "neutral"
                          }
                          className="text-xs font-bold"
                        >
                          {ticket.status.replace("_", " ")}
                        </Badge>
                        <span className="text-xs text-muted">
                          {ticket.tableNumber != null ? `Table ${ticket.tableNumber}` : "Kitchen"}
                        </span>
                        <span className="font-mono text-[10px] text-muted">
                          {formatTimeAgo(ticket.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {ticket.status === "PENDING" && (
                          <Button
                            size="sm"
                            disabled={busyTicketId === ticket.id}
                            onClick={() =>
                              void runTicketAction(ticket.id, () => startTicket(ticket.id))
                            }
                          >
                            <Play className="size-3.5" /> Accept
                          </Button>
                        )}
                        {ticket.status === "IN_PROGRESS" && (
                          <Button
                            size="sm"
                            disabled={busyTicketId === ticket.id}
                            onClick={() =>
                              void runTicketAction(ticket.id, () => completeTicket(ticket.id))
                            }
                          >
                            <Check className="size-3.5" /> Mark Ready
                          </Button>
                        )}
                        <Link to={PATHS.chef.tickets}>
                          <Button size="sm" variant="outline">
                            View
                          </Button>
                        </Link>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                      {ticket.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between border-b border-border/50 py-1.5"
                        >
                          <span className="truncate pr-2 font-medium text-foreground">
                            {item.foodName} × {item.quantity}
                          </span>
                          <span className="shrink-0 text-muted">{item.status.replace("_", " ")}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </section>

        <section>
          <Card title="Kitchen Performance" className="space-y-4 rounded-2xl shadow-xs">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-primary/10 p-3">
                <p className="text-xs text-muted">Avg Prep Time (today)</p>
                <p className="text-lg font-black text-primary">
                  {stats.avgPrepMinutes == null ? "—" : `${stats.avgPrepMinutes} min`}
                </p>
              </div>
              <div className="rounded-lg bg-success/10 p-3">
                <p className="text-xs text-muted">Ready Today</p>
                <p className="text-lg font-black text-success">{stats.readyToday}</p>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
                Priority Items (Low Stock)
              </h4>
              {stockAlerts.outOfStock.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {stockAlerts.outOfStock.slice(0, 3).map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-rose-500">
                      <span className="inline-flex max-w-[140px] items-center gap-1.5 font-bold">
                        <X className="size-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-bold">OUT</span>
                    </li>
                  ))}
                </ul>
              ) : stockAlerts.lowStock.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {stockAlerts.lowStock.slice(0, 3).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between text-amber-600 dark:text-amber-400"
                    >
                      <span className="inline-flex max-w-[140px] items-center gap-1.5 font-semibold">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span>
                        {item.stock} / {item.min} {item.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-1 text-xs text-muted">
                  <Package className="size-3.5" /> All ingredients well stocked
                </p>
              )}
            </div>

            {data.dataAsOf && (
              <p className="border-t border-border pt-3 text-[11px] text-muted">
                Report data as of {new Date(data.dataAsOf).toLocaleTimeString()} (updates via
                events, may lag slightly).
              </p>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
