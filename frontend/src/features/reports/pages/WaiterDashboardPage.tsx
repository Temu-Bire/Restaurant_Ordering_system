import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  Smartphone,
  Timer,
  Truck,
  Users,
  Utensils,
  X,
  Zap,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import OrderRow from "../../orders/components/OrderRow";
import OrderDetailsModal from "../../orders/components/OrderDetailsModal";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { cleanupExpiredHolds, updateOrderStatus } from "../../orders/api/ordersApi";
import { listPayments } from "../../payments/api/paymentsApi";
import type { Payment } from "../../payments/types";
import { useNotifications } from "../../notifications/context/NotificationsContext";
import { PATHS } from "../../../app/paths";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { formatTableName } from "../../../shared/utils/formatTableName";
import { updateTableStatus } from "../../tables/api/tablesApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import type { Order, OrderStatus } from "../../orders/types";

type OrderViewTab = "active" | "tables" | "ready";

export default function WaiterDashboardPage() {
  const { t } = useTranslation();
  const { eventCounter } = useNotifications();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [tableNotice, setTableNotice] = useState("");
  const [holdsNotice, setHoldsNotice] = useState("");
  const [releasingHolds, setReleasingHolds] = useState(false);
  const [orderTab, setOrderTab] = useState<OrderViewTab>("active");
  const firstEventRef = useRef(true);

  const loadDashboard = useCallback(async () => {
    try {
      const [res, paymentList] = await Promise.all([
        getStaffDashboard(),
        listPayments().catch(() => [] as Payment[]),
      ]);
      setLoadError("");
      setData(res);
      setPayments(Array.isArray(paymentList) ? paymentList : []);
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load dashboard");
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const interval = setInterval(() => {
      void loadDashboard();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  useEffect(() => {
    if (firstEventRef.current) {
      firstEventRef.current = false;
      return;
    }
    if (eventCounter > 0) void loadDashboard();
  }, [eventCounter, loadDashboard]);

  async function handleReleaseExpiredHolds() {
    setReleasingHolds(true);
    setHoldsNotice("");
    setActionError("");
    try {
      const result = await cleanupExpiredHolds();
      setHoldsNotice(`Released ${result.releasedTables} expired hold(s).`);
      await loadDashboard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to release expired holds");
    } finally {
      setReleasingHolds(false);
    }
  }

  async function handleUpdateStatus(id: string, status: OrderStatus) {
    setActionError("");
    try {
      await updateOrderStatus(id, status);
      await loadDashboard();
      setSelectedOrder(null);
    } catch (err) {
      console.error("Failed to update status", err);
      setActionError(err instanceof Error ? err.message : "Failed to update order status");
    }
  }

  async function handleQuickTableAction(tableId: string, status: "cleaning" | "available") {
    setActionError("");
    try {
      await updateTableStatus(tableId, status);
      setTableNotice(`Table marked as ${status}.`);
      await loadDashboard();
      setTimeout(() => setTableNotice(""), 3000);
    } catch (err) {
      console.error(err);
      setActionError(err instanceof Error ? err.message : "Failed to update table status");
    }
  }

  const today = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  const tables = data?.tables ?? {
    total: 0,
    available: 0,
    occupied: data?.occupiedTables ?? 0,
    cleaning: 0,
    reserved: 0,
    list: [],
  };

  const recentOrders = useMemo(() => data?.orders?.recent ?? [], [data]);
  const occupiedTableNames = useMemo(
    () =>
      new Set(
        tables.list
          .filter((tbl) => tbl.status === "occupied")
          .flatMap((tbl) => [tbl.id, tbl.name])
      ),
    [tables.list]
  );

  const activeOrders = useMemo(
    () => recentOrders.filter((o) => o.status !== "completed" && o.status !== "cancelled"),
    [recentOrders]
  );

  const occupiedTableOrders = useMemo(
    () => activeOrders.filter((o) => o.table && occupiedTableNames.has(o.table)),
    [activeOrders, occupiedTableNames]
  );

  const readyOrders = useMemo(
    () =>
      activeOrders.filter(
        (o) => o.status === "ready" || o.status === "out_for_delivery"
      ),
    [activeOrders]
  );

  const displayedOrders =
    orderTab === "tables"
      ? occupiedTableOrders
      : orderTab === "ready"
        ? readyOrders
        : activeOrders;

  const paymentTotals = useMemo(
    () =>
      payments
        .filter((p) => {
          if (!p.paid) return false;
          const d = new Date(p.date);
          const now = new Date();
          return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate()
          );
        })
        .reduce(
          (acc, p) => {
            if (p.method === "cash") acc.cash += p.amount;
            else if (p.method === "card") acc.card += p.amount;
            else acc.mobile += p.amount;
            return acc;
          },
          { cash: 0, card: 0, mobile: 0 }
        ),
    [payments]
  );

  if (!data) {
    if (loadError) {
      return (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm font-semibold text-rose-500">Failed to load dashboard: {loadError}</p>
          <Button size="sm" onClick={() => void loadDashboard()}>Retry</Button>
        </div>
      );
    }
    return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  }

  const counts = data.operationalCounts ?? {
    actionRequired: (data.pending ?? 0) + (data.confirmed ?? 0),
    preparing: data.preparing ?? 0,
    readyForServingOrPickup: data.ready ?? 0,
    awaitingDeliveryHandover: 0,
    completedToday: data.completed ?? 0,
  };

  const stockAlerts = data.stockAlerts ?? { lowStock: [], outOfStock: [] };

  return (
    <>
      <PageHeader
        title="Waiter Dashboard"
        description={`Tables, orders & payments · ${today}`}
        action={
          <div className="flex items-center gap-2">
            <Link to={`${PATHS.waiter.orders}?tab=new`}>
              <Button size="sm">
                <Plus className="mr-1 size-4" /> New Order
              </Button>
            </Link>
            <Link to={PATHS.waiter.payments}>
              <Button size="sm" variant="outline">
                <CreditCard className="mr-1 size-4" /> Payments
              </Button>
            </Link>
          </div>
        }
      />

      {data.dataAsOf && (
        <p className="-mt-3 mb-4 text-[11px] text-muted">
          Updated {new Date(data.dataAsOf).toLocaleTimeString()} via live events.
        </p>
      )}

      {tableNotice && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs font-semibold text-success">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{tableNotice}</span>
        </div>
      )}

      {actionError && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            {actionError}
          </span>
          <button type="button" onClick={() => setActionError("")} aria-label="Dismiss error">
            <X className="size-4" />
          </button>
        </div>
      )}

      {(stockAlerts.outOfStock.length > 0 || stockAlerts.lowStock.length > 0) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-bold">Menu Alert: </span>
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
          <Link to={PATHS.waiter.menu} className="text-xs font-bold underline">
            Check Availability →
          </Link>
        </div>
      )}

      {/* KPI Row */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          label="Action Required"
          value={counts.actionRequired}
          tone="primary"
          icon={<Zap className="size-5" />}
        />
        <StatCard
          label="Occupied Tables"
          value={tables.occupied}
          tone="primary"
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="In Kitchen"
          value={counts.preparing}
          tone="purple"
          icon={<Utensils className="size-5" />}
        />
        <StatCard
          label="Ready to Serve"
          value={counts.readyForServingOrPickup}
          tone="info"
          icon={<CheckCircle2 className="size-5" />}
        />
        <StatCard
          label="Out for Delivery"
          value={counts.awaitingDeliveryHandover}
          tone="primary"
          icon={<Truck className="size-5" />}
        />
        <StatCard
          label="Completed Today"
          value={counts.completedToday}
          tone="success"
          icon={<Bell className="size-5" />}
        />
      </div>

      {/* Main 2-column grid */}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left Column: Active Orders */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterTabs
              value={orderTab}
              onChange={(v) => setOrderTab(v as OrderViewTab)}
              tabs={[
                { value: "active", label: "Active Orders", count: activeOrders.length },
                { value: "tables", label: "Occupied Tables", count: occupiedTableOrders.length },
                { value: "ready", label: "Ready / Handover", count: readyOrders.length },
              ]}
            />
            <Link
              to={PATHS.waiter.orders}
              className="text-xs font-semibold text-primary hover:underline"
            >
              All Orders →
            </Link>
          </div>

          <div className="space-y-3">
            {displayedOrders.length === 0 ? (
              <Card className="rounded-2xl py-10 text-center text-sm text-muted">
                No orders in this view right now.
              </Card>
            ) : (
              displayedOrders.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onClick={() => setSelectedOrder(order)}
                />
              ))
            )}
          </div>
        </section>

        {/* Right Column: Tables, Payments, Quick Actions */}
        <aside className="space-y-5">
          <Card
            title="Tables Overview"
            action={
              <Link to={PATHS.waiter.tables} className="text-xs font-semibold text-primary hover:underline">
                Floor Map →
              </Link>
            }
            className="rounded-2xl shadow-xs space-y-3"
          >
            {tables.list.length > 0 ? (
              <>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-emerald-500/10 p-2">
                    <span className="block text-[10px] text-muted">Free</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      {tables.available}
                    </span>
                  </div>
                  <div className="rounded-lg bg-rose-500/10 p-2">
                    <span className="block text-[10px] text-muted">Occupied</span>
                    <span className="font-black text-rose-600 dark:text-rose-400">
                      {tables.occupied}
                    </span>
                  </div>
                  <div className="rounded-lg bg-blue-500/10 p-2">
                    <span className="block text-[10px] text-muted">Cleaning</span>
                    <span className="font-black text-blue-600 dark:text-blue-400">
                      {tables.cleaning}
                    </span>
                  </div>
                  <div className="rounded-lg bg-amber-500/10 p-2">
                    <span className="block text-[10px] text-muted">Reserved</span>
                    <span className="font-black text-amber-600 dark:text-amber-400">
                      {tables.reserved}
                    </span>
                  </div>
                </div>

                <div className="max-h-60 space-y-1.5 overflow-y-auto border-t border-border pt-3">
                  {tables.list.map((tbl) => (
                    <div
                      key={tbl.id}
                      className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-xs ${
                        tbl.status === "occupied" ? "bg-rose-500/5" : ""
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`size-2.5 rounded-full ${
                            tbl.status === "available"
                              ? "bg-emerald-500"
                              : tbl.status === "occupied"
                                ? "bg-rose-500"
                                : tbl.status === "cleaning"
                                  ? "bg-blue-500"
                                  : "bg-amber-500"
                          }`}
                        />
                        <span className="font-bold text-foreground">{formatTableName(tbl.name)}</span>
                        <span className="text-muted">({tbl.seats}s)</span>
                      </div>
                      {tbl.status === "occupied" && (
                        <button
                          type="button"
                          onClick={() => void handleQuickTableAction(tbl.id, "cleaning")}
                          className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-blue-700"
                        >
                          <Clock className="size-3" />
                          <span>Cleaning</span>
                        </button>
                      )}
                      {tbl.status === "cleaning" && (
                        <button
                          type="button"
                          onClick={() => void handleQuickTableAction(tbl.id, "available")}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="size-3" />
                          <span>Available</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted">No tables configured.</p>
            )}
          </Card>

          <Card
            title="Today's Payments"
            action={
              <Link to={PATHS.waiter.payments} className="text-xs font-semibold text-primary hover:underline">
                Record Payment →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-surface-secondary p-2.5">
                <Banknote className="mx-auto mb-1 size-4 text-emerald-500" />
                <p className="text-[11px] text-muted">Cash</p>
                <p className="text-sm font-black text-foreground">{formatCurrency(paymentTotals.cash)}</p>
              </div>
              <div className="rounded-xl bg-surface-secondary p-2.5">
                <CreditCard className="mx-auto mb-1 size-4 text-primary" />
                <p className="text-[11px] text-muted">Card</p>
                <p className="text-sm font-black text-foreground">{formatCurrency(paymentTotals.card)}</p>
              </div>
              <div className="rounded-xl bg-surface-secondary p-2.5">
                <Smartphone className="mx-auto mb-1 size-4 text-blue-500" />
                <p className="text-[11px] text-muted">Mobile</p>
                <p className="text-sm font-black text-foreground">{formatCurrency(paymentTotals.mobile)}</p>
              </div>
            </div>
          </Card>

          <Card title="Quick Actions" className="rounded-2xl shadow-xs space-y-2">
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={() => void handleReleaseExpiredHolds()}
              disabled={releasingHolds}
            >
              <Timer className="size-4" />
              <span>{releasingHolds ? "Releasing…" : "Release Expired Table Holds"}</span>
            </Button>
            {holdsNotice && <p className="text-xs text-muted">{holdsNotice}</p>}
            <Link to={PATHS.waiter.menu} className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Utensils className="size-4" />
                <span>Menu &amp; Availability</span>
              </Button>
            </Link>
            <Link to={PATHS.waiter.tables} className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Users className="size-4" />
                <span>Tables</span>
              </Button>
            </Link>
          </Card>
        </aside>
      </div>

      {selectedOrder && (
        <OrderDetailsModal
          key={selectedOrder.id}
          order={selectedOrder}
          actorRole="WAITER"
          onClose={() => setSelectedOrder(null)}
          onSave={handleUpdateStatus}
          onOrderUpdated={(updated) => {
            setSelectedOrder(updated);
            void loadDashboard();
          }}
        />
      )}
    </>
  );
}
