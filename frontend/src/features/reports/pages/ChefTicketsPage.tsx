import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  Check,
  ChefHat,
  Flame,
  Package,
  Play,
  RefreshCw,
  Timer,
  Utensils,
  X,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Select from "../../../shared/components/ui/Select";
import {
  cancelTicket,
  cancelTicketItem,
  completeTicket,
  completeTicketItem,
  listStations,
  listTickets,
  listTicketsByStation,
  startTicket,
  startTicketItem,
  type KitchenStation,
  type KitchenTicket,
  type TicketItem,
  type TicketStatus,
} from "../../kitchen/api/kitchenApi";
import { useNotifications } from "../../notifications/context/NotificationsContext";
import { useTranslation } from "../../../shared/hooks/useTranslation";

type StatusFilter = "all" | TicketStatus;

const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROGRESS", label: "Preparing" },
  { value: "READY", label: "Ready" },
];

function waitingFor(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
}

function modifierText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  try {
    const text = JSON.stringify(value);
    return text === "{}" || text === "[]" ? "" : text;
  } catch {
    return "";
  }
}

function playBeep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.36);
  } catch {
    // sound is best-effort only
  }
}

export default function ChefTicketsPage() {
  const { t } = useTranslation();
  const { eventCounter } = useNotifications();
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filterStatus, setFilterStatus] = useState<StatusFilter>("all");
  const [stationId, setStationId] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);
  const firstEventRef = useRef(true);

  const loadTickets = useCallback(async () => {
    setRefreshing(true);
    try {
      setLoadError("");
      const fetched = stationId
        ? await listTicketsByStation(stationId)
        : await listTickets({ limit: 100 });
      // The queue shows work still to do plus just-finished tickets.
      setTickets(fetched.filter((ticket) => ticket.status !== "CANCELLED"));
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load tickets");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [stationId]);

  useEffect(() => {
    void loadTickets();
    listStations({ isActive: true })
      .then(setStations)
      .catch(() => setStations([]));
  }, [loadTickets]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => void loadTickets(), 15000);
    return () => clearInterval(interval);
  }, [autoRefresh, loadTickets]);

  // Live push: refetch the queue (and beep) on every socket notification.
  useEffect(() => {
    if (firstEventRef.current) {
      firstEventRef.current = false;
      return;
    }
    if (eventCounter > 0) {
      void loadTickets();
      if (soundEnabled) playBeep();
    }
  }, [eventCounter, loadTickets, soundEnabled]);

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
      await loadTickets();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update the ticket");
    } finally {
      setBusyTicketId(null);
    }
  }

  async function runItemAction(
    ticket: KitchenTicket,
    item: TicketItem,
    action: (ticketId: string, itemId: string) => Promise<unknown>,
  ) {
    setBusyTicketId(ticket.id);
    setActionError("");
    try {
      await action(ticket.id, item.id);
      await loadTickets();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update the item");
    } finally {
      setBusyTicketId(null);
    }
  }

  const stationName = useCallback(
    (id: string | null) => stations.find((s) => s.id === id)?.name ?? null,
    [stations],
  );

  const visibleTickets =
    filterStatus === "all"
      ? tickets
      : tickets.filter((ticket) => ticket.status === filterStatus);

  const countFor = (status: StatusFilter) =>
    status === "all" ? tickets.length : tickets.filter((x) => x.status === status).length;

  if (loading) return <p className="py-10 text-center text-muted">{t("loading")}</p>;

  if (loadError && tickets.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm font-semibold text-rose-500">Failed to load tickets: {loadError}</p>
        <Button size="sm" onClick={() => void loadTickets()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Kitchen Tickets"
        description={`Live preparation queue · ${today}`}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-surface-secondary p-1" role="group" aria-label="Ticket status filters">
            {STATUS_TABS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => setFilterStatus(filter.value)}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterStatus === filter.value
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground hover:bg-surface-secondary/80"
                }`}
                aria-pressed={filterStatus === filter.value}
              >
                <span>{filter.label}</span>
                <span className="flex size-4 items-center justify-center rounded-full bg-primary/20 text-[10px] font-bold text-primary">
                  {countFor(filter.value)}
                </span>
              </button>
            ))}
          </div>
          <Select
            value={stationId}
            onChange={(e) => setStationId(e.target.value)}
            options={[
              { value: "", label: "All stations" },
              ...stations.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={autoRefresh ? "secondary" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
          >
            <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>{autoRefresh ? "Auto Refresh On" : "Manual Refresh"}</span>
          </Button>
          <Button
            variant={soundEnabled ? "secondary" : "outline"}
            size="sm"
            onClick={() => setSoundEnabled(!soundEnabled)}
          >
            <Bell className="size-4" />
            <span>{soundEnabled ? "Sound On" : "Sound Off"}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void loadTickets()}>
            <RefreshCw className="size-4" />
            <span>Refresh Now</span>
          </Button>
        </div>
      </div>

      {(loadError || actionError) && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <AlertCircle className="size-4 shrink-0" />
          <span>{actionError || loadError}</span>
        </div>
      )}

      <div className="space-y-4">
        {visibleTickets.length === 0 ? (
          <Card className="rounded-2xl py-16 text-center shadow-xs">
            <ChefHat className="mx-auto mb-4 size-16 text-muted/30" />
            <h3 className="mb-1 text-lg font-bold text-foreground">No Tickets in Queue</h3>
            <p className="text-sm text-muted">
              All caught up! New confirmed orders appear here as kitchen tickets.
            </p>
          </Card>
        ) : (
          visibleTickets.map((ticket) => {
            const busy = busyTicketId === ticket.id;
            const openItems = ticket.items.filter(
              (item) => item.status === "PENDING" || item.status === "IN_PROGRESS",
            );
            return (
              <Card
                key={ticket.id}
                className={`rounded-xl border-l-4 shadow-xs transition-all hover:shadow-sm ${
                  ticket.status === "IN_PROGRESS"
                    ? "border-primary"
                    : ticket.status === "READY"
                      ? "border-emerald-500"
                      : ticket.status === "SERVED"
                        ? "border-border"
                        : "border-amber-500"
                }`}
              >
                <div className="p-4">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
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
                      {ticket.priority > 0 && (
                        <Badge variant="neutral" className="text-[10px] font-bold">
                          <Flame className="mr-0.5 size-2.5" /> Priority {ticket.priority}
                        </Badge>
                      )}
                      <div className="flex items-center gap-3 text-xs text-muted">
                        {ticket.tableNumber != null && (
                          <span className="inline-flex items-center gap-1 font-medium text-foreground">
                            <Utensils className="size-3.5 text-primary" />
                            Table {ticket.tableNumber}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Timer className="size-3.5" />
                          {waitingFor(ticket.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {ticket.status === "PENDING" && (
                        <Button
                          size="sm"
                          onClick={() => void runTicketAction(ticket.id, () => startTicket(ticket.id))}
                          disabled={busy}
                        >
                          <Play className="size-3.5" />
                          <span>Accept</span>
                        </Button>
                      )}
                      {ticket.status === "IN_PROGRESS" && (
                        <Button
                          size="sm"
                          onClick={() => void runTicketAction(ticket.id, () => completeTicket(ticket.id))}
                          disabled={busy}
                        >
                          <Check className="size-3.5" />
                          <span>Mark Ready</span>
                        </Button>
                      )}
                      {ticket.status === "READY" && (
                        <span className="text-xs font-medium text-emerald-600">
                          Ready — waiting for the waiter handover
                        </span>
                      )}
                      {(ticket.status === "PENDING" || ticket.status === "IN_PROGRESS") && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(`Cancel ticket #${ticket.orderNumber}?`)) {
                              void runTicketAction(ticket.id, () => cancelTicket(ticket.id));
                            }
                          }}
                        >
                          <X className="size-3.5" />
                          <span>Cancel</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {ticket.notes && (
                    <p className="mb-2 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                      Note: {ticket.notes}
                    </p>
                  )}

                  <div className="space-y-1">
                    {ticket.items.map((item) => {
                      const modifiers = modifierText(item.modifiers);
                      const station = stationName(item.stationId);
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 border-b border-border/50 py-2 last:border-0"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                              <span className="text-sm font-bold text-primary">{item.quantity}</span>
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{item.foodName}</p>
                              <p className="text-xs text-muted">
                                {[station, modifiers, item.notes].filter(Boolean).join(" · ")}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <Badge
                              variant={
                                item.status === "IN_PROGRESS"
                                  ? "preparing"
                                  : item.status === "READY"
                                    ? "ready"
                                    : item.status === "CANCELLED"
                                      ? "cancelled"
                                      : "neutral"
                              }
                              className="text-[10px] font-bold"
                            >
                              {item.status.replace("_", " ")}
                            </Badge>
                            {ticket.status !== "READY" && ticket.status !== "SERVED" && (
                              <>
                                {item.status === "PENDING" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => void runItemAction(ticket, item, startTicketItem)}
                                  >
                                    Start
                                  </Button>
                                )}
                                {item.status === "IN_PROGRESS" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => void runItemAction(ticket, item, completeTicketItem)}
                                  >
                                    <Check className="size-3.5" /> Done
                                  </Button>
                                )}
                                {(item.status === "PENDING" || item.status === "IN_PROGRESS") && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void runItemAction(ticket, item, cancelTicketItem)}
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 disabled:opacity-40"
                                  >
                                    <X className="size-3.5" /> Cancel item
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-medium text-muted">
                      <Package className="size-3.5" />
                      {ticket.items.reduce((sum, item) => sum + item.quantity, 0)} items
                      {openItems.length > 0 && ticket.status === "IN_PROGRESS"
                        ? ` · ${openItems.length} item(s) still open`
                        : ""}
                    </span>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
