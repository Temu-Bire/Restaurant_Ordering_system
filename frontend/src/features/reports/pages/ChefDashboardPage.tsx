import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChefHat,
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
  const [dashboard, setDashboard] = useState<StaffDashboardData | null>(null);
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filterStatus, setFilterStatus] = useState<QueueFilter>("all");
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const firstEventRef = useRef(true);

  const loadDashboard = useCallback(async () => {
    try {
      const [ticketList, staffDash] = await Promise.all([
        listTickets({ limit: 100 }),
        getStaffDashboard().catch(() => null),
      ]);
      setLoadError("");
      setTickets(ticketList.filter((ticket) => ticket.status !== "CANCELLED"));
      if (staffDash) setDashboard(staffDash);
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load kitchen queue");
    } finally {
      setLoading(false);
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
      (x) => (x.status === "READY" || x.status === "SERVED") && isToday(x.completedAt)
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

  const openTickets = useMemo(
    () =>
      tickets
        .filter(
          (ticket) =>
            ticket.status === "PENDING" ||
            ticket.status === "IN_PROGRESS" ||
            ticket.status === "READY"
        )
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [tickets]
  );

  const queueTickets = useMemo(() => {
    const filtered =
      filterStatus === "all"
        ? openTickets
        : openTickets.filter((ticket) => ticket.status === filterStatus);
    return filtered.slice(0, 8);
  }, [openTickets, filterStatus]);

  if (loading) {
    return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  }

  if (loadError && tickets.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm font-semibold text-rose-500">Failed to load dashboard: {loadError}</p>
        <Button size="sm" onClick={() => void loadDashboard()}>
          Retry
        </Button>
      </div>
    );
  }

  const stockAlerts = dashboard?.stockAlerts ?? { lowStock: [], outOfStock: [] };

  const statusFilters: Array<{ value: QueueFilter; label: string; count: number }> = [
    { value: "all", label: "All Open", count: openTickets.length },
    { value: "PENDING", label: "New", count: stats.pending },
    { value: "IN_PROGRESS", label: "Preparing", count: stats.preparing },
    { value: "READY", label: "Ready", count: stats.ready },
  ];

  return (
    <>
      <PageHeader
        title="Kitchen Dashboard"
        description={`Live ticket queue & preparation status · ${today}`}
        action={
          <Link to={PATHS.chef.tickets}>
            <Button size="sm">
              <ChefHat className="mr-1.5 size-4" /> Full KDS Board
            </Button>
          </Link>
        }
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
            Update Stock →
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

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {statusFilters.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => setFilterStatus(filter.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filterStatus === filter.value
                      ? "bg-primary text-white shadow-xs"
                      : "bg-surface-secondary text-foreground hover:bg-surface-secondary/80"
                  }`}
                >
                  <span>{filter.label}</span>
                  <span
                    className={`flex size-4 items-center justify-center rounded-full text-[10px] font-bold ${
                      filterStatus === filter.value
                        ? "bg-white/20 text-white"
                        : "bg-primary/15 text-primary"
                    }`}
                  >
                    {filter.count}
                  </span>
                </button>
              ))}
            </div>
            <Link to={PATHS.chef.tickets} className="text-xs font-semibold text-primary hover:underline">
              Full Ticket View →
            </Link>
          </div>

          <div className="space-y-3">
            {queueTickets.length === 0 ? (
              <Card className="rounded-2xl py-12 text-center text-sm text-muted">
                No kitchen tickets in this filter right now.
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
                          #ORD-{ticket.orderNumber}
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
                          {ticket.tableNumber != null ? `Table ${ticket.tableNumber}` : "Takeaway / Delivery"}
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
                            Details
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

        <aside className="space-y-5">
          <Card title="Kitchen Performance" className="space-y-4 rounded-2xl shadow-xs">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-primary/10 p-3">
                <p className="text-xs text-muted">Avg Prep Time</p>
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
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
                  Low Stock Ingredients
                </h4>
                <Link to={PATHS.chef.inventory} className="text-[11px] font-semibold text-primary hover:underline">
                  Manage →
                </Link>
              </div>
              {stockAlerts.outOfStock.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {stockAlerts.outOfStock.slice(0, 4).map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-rose-500">
                      <span className="inline-flex max-w-[160px] items-center gap-1.5 font-bold">
                        <X className="size-3.5 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="font-bold">OUT</span>
                    </li>
                  ))}
                </ul>
              ) : stockAlerts.lowStock.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {stockAlerts.lowStock.slice(0, 4).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between text-amber-600 dark:text-amber-400"
                    >
                      <span className="inline-flex max-w-[160px] items-center gap-1.5 font-semibold">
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
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <Package className="size-3.5" /> All ingredients well stocked
                </p>
              )}
            </div>

            {dashboard?.dataAsOf && (
              <p className="border-t border-border pt-3 text-[11px] text-muted">
                Synced {new Date(dashboard.dataAsOf).toLocaleTimeString()}.
              </p>
            )}
          </Card>

          <Card title="Quick Links" className="rounded-2xl shadow-xs space-y-2">
            <Link to={PATHS.chef.menu} className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Utensils className="size-4" />
                <span>Update Dish Availability</span>
              </Button>
            </Link>
            <Link to={PATHS.chef.inventory} className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Package className="size-4" />
                <span>Record Stock Changes</span>
              </Button>
            </Link>
          </Card>
        </aside>
      </div>
    </>
  );
}
