import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Zap, CreditCard, Banknote, Utensils, Truck, CheckCircle2, AlertTriangle, Users, Clock, Bell, MapPin, Plus, Timer } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import OrderRow from "../../orders/components/OrderRow";
import OrderDetailsModal from "../../orders/components/OrderDetailsModal";
import StaffAvailabilityControls from "../../menu/components/StaffAvailabilityControls";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { cleanupExpiredHolds, updateOrderStatus } from "../../orders/api/ordersApi";
import { listPayments } from "../../payments/api/paymentsApi";
import type { Payment } from "../../payments/types";
import { useNotifications } from "../../notifications/context/NotificationsContext";
import { PATHS } from "../../../app/paths";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { updateTableStatus } from "../../tables/api/tablesApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import type { Order, OrderStatus } from "../../orders/types";

export default function WaiterDashboardPage() {
  const { t } = useTranslation();
  const { eventCounter } = useNotifications();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadError, setLoadError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [tableNotice, setTableNotice] = useState("");
  const [holdsNotice, setHoldsNotice] = useState("");
  const [releasingHolds, setReleasingHolds] = useState(false);
  const firstEventRef = useRef(true);

  const loadDashboard = useCallback(async () => {
    try {
      const [res, paymentList] = await Promise.all([
        getStaffDashboard(),
        listPayments().catch(() => [] as Payment[]),
      ]);
      setLoadError("");
      setData(res);
      setPayments(paymentList);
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
    try {
      const result = await cleanupExpiredHolds();
      setHoldsNotice(`Released ${result.releasedTables} expired hold(s).`);
      await loadDashboard();
    } catch (err) {
      setHoldsNotice(err instanceof Error ? err.message : "Failed to release expired holds");
    } finally {
      setReleasingHolds(false);
    }
  }

  const today = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  async function handleUpdateStatus(id: string, status: OrderStatus) {
    try {
      await updateOrderStatus(id, status);
      await loadDashboard();
      setSelectedOrder(null);
    } catch (err) {
      console.error("Failed to update status", err);
    }
  }

  async function handleQuickTableAction(tableId: string, status: "cleaning" | "available") {
    try {
      await updateTableStatus(tableId, status);
      setTableNotice(`Table marked as ${status}`);
      await loadDashboard();
      setTimeout(() => setTableNotice(""), 3000);
    } catch (err) {
      console.error(err);
    }
  }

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

  const tables = data.tables ?? {
    total: 0,
    available: 0,
    occupied: data.occupiedTables ?? 0,
    cleaning: 0,
    reserved: 0,
    list: [],
  };

  const stockAlerts = data.stockAlerts ?? {
    lowStock: [],
    outOfStock: [],
  };

  // Orders on currently occupied tables (no per-waiter table assignment model)
  const myTablesOrders = data.orders?.recent?.filter((o) =>
    o.table && tables.list?.some((t) => t.id === o.table && t.status === "occupied")
  ) || [];

  const paymentTotals = payments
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
      { cash: 0, card: 0, mobile: 0 },
    );

  return (
    <>
      <PageHeader
        title="Waiter Dashboard"
        description={`Your tables, orders & payments · ${today}`}
      />

      {data.dataAsOf && (
        <p className="-mt-3 mb-4 text-[11px] text-muted">
          Report data as of {new Date(data.dataAsOf).toLocaleTimeString()} (updates via events, may
          lag slightly).
        </p>
      )}

      {tableNotice && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-xs font-semibold text-success">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{tableNotice}</span>
        </div>
      )}

      {/* Stock Alerts Notice */}
      {(stockAlerts.outOfStock.length > 0 || stockAlerts.lowStock.length > 0) && (
        <div className="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs font-semibold text-amber-700 dark:text-amber-400 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-bold">Menu Alert: </span>
              {stockAlerts.outOfStock.length > 0 && (
                <span className="text-rose-600 font-bold">
                  {stockAlerts.outOfStock.map((i) => i.name).join(", ")} OUT OF STOCK.{" "}
                </span>
              )}
              {stockAlerts.lowStock.length > 0 && (
                <span>
                  Low: {stockAlerts.lowStock.map((i) => i.name).join(", ")}.
                </span>
              )}
            </div>
          </div>
          <Link to="/waiter/menu" className="text-xs font-bold underline">
            Check Availability →
          </Link>
        </div>
      )}

      {/* Waiter KPI Cards - Focus on Tables, Service & Payments */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 mb-6">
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
          label="Orders In Kitchen"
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
          label="Delivery Handover"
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

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left Column: Orders on occupied tables */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">Orders on Occupied Tables</h2>
            <Link
              to="/waiter/orders"
              className="text-xs font-semibold text-primary hover:underline"
            >
              All Orders →
            </Link>
          </div>

          <div className="space-y-3">
            {myTablesOrders.length === 0 && data.orders?.recent?.length === 0 ? (
              <Card className="py-8 text-center text-sm text-muted rounded-2xl">
                No active orders on your tables.
              </Card>
            ) : myTablesOrders.length === 0 ? (
              <Card className="py-8 text-center text-sm text-muted rounded-2xl">
                No orders on occupied tables right now.
              </Card>
            ) : (
              myTablesOrders.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onClick={() => setSelectedOrder(order)}
                />
              ))
            )}
          </div>
        </section>

        {/* All Orders Requiring Action */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">Orders Requiring Action</h2>
            <Link
              to="/waiter/orders"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Full Order Board →
            </Link>
          </div>

          <div className="space-y-3">
            {!data.orders?.recent || data.orders.recent.length === 0 ? (
              <Card className="py-8 text-center text-sm text-muted rounded-2xl">
                No active orders at the moment.
              </Card>
            ) : (
              data.orders.recent.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  onClick={() => setSelectedOrder(order)}
                />
              ))
            )}
          </div>
        </section>

        {/* Right Column: Tables overview */}
        <section className="space-y-6">
          {/* Tables status */}
          <Card
            title="Tables Overview"
            action={
              <Link to="/waiter/tables" className="text-xs font-semibold text-primary hover:underline">
                Table Map →
              </Link>
            }
            className="rounded-2xl shadow-xs space-y-3"
          >
            {tables.list && tables.list.length > 0 ? (
              <>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-emerald-500/10 p-2">
                    <span className="text-[10px] text-muted block">Available</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      {tables.available}
                    </span>
                  </div>
                  <div className="rounded-lg bg-rose-500/10 p-2">
                    <span className="text-[10px] text-muted block">Occupied</span>
                    <span className="font-black text-rose-600 dark:text-rose-400">
                      {tables.occupied}
                    </span>
                  </div>
                  <div className="rounded-lg bg-blue-500/10 p-2">
                    <span className="text-[10px] text-muted block">Cleaning</span>
                    <span className="font-black text-blue-600 dark:text-blue-400">
                      {tables.cleaning}
                    </span>
                  </div>
                  <div className="rounded-lg bg-amber-500/10 p-2">
                    <span className="text-[10px] text-muted block">Reserved</span>
                    <span className="font-black text-amber-600 dark:text-amber-400">
                      {tables.reserved}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3 max-h-64 overflow-y-auto">
                  <span className="text-[11px] font-bold uppercase text-muted block">Table List</span>
                  {tables.list.map((tbl) => (
                    <div
                      key={tbl.id}
                      className={`flex items-center justify-between text-xs py-2 border-b border-border/40 ${
                        tbl.status === "occupied" ? "bg-rose-500/5" : ""
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`size-2.5 rounded-full ${
                            tbl.status === "available" ? "bg-emerald-500" :
                            tbl.status === "occupied" ? "bg-rose-500" :
                            tbl.status === "cleaning" ? "bg-blue-500" :
                            "bg-amber-500"
                          }`}
                        />
                        <span className="font-bold text-foreground">{tbl.name}</span>
                        <span className="text-muted">({tbl.seats}s)</span>
                      </div>
                      {tbl.status === "occupied" && (
                        <button
                          type="button"
                          onClick={() => handleQuickTableAction(tbl.id, "cleaning")}
                          className="inline-flex items-center gap-1 rounded bg-blue-600 hover:bg-blue-700 text-white px-2 py-0.5 text-[10px] font-bold"
                        >
                          <Clock className="size-3" />
                          <span>Cleaning</span>
                        </button>
                      )}
                      {tbl.status === "cleaning" && (
                        <button
                          type="button"
                          onClick={() => handleQuickTableAction(tbl.id, "available")}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 text-[10px] font-bold"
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
              <p className="text-xs text-muted">No occupied tables.</p>
            )}
          </Card>

          {/* Quick Menu Food Availability Switcher */}
          <StaffAvailabilityControls />

          {/* Payment Quick Stats */}
          <Card
            title="Today's Payment Summary"
            action={
              <Link to="/waiter/payments" className="text-xs font-semibold text-primary hover:underline">
                Record Payment →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-surface-secondary p-3">
                <CreditCard className="size-5 mx-auto text-primary mb-1" />
                <p className="text-xs text-muted">Card</p>
                <p className="text-lg font-black text-primary">{formatCurrency(paymentTotals.card)}</p>
              </div>
              <div className="rounded-lg bg-surface-secondary p-3">
                <Banknote className="size-5 mx-auto text-emerald-500 mb-1" />
                <p className="text-xs text-muted">Cash</p>
                <p className="text-lg font-black text-emerald-500">{formatCurrency(paymentTotals.cash)}</p>
              </div>
              <div className="rounded-lg bg-surface-secondary p-3">
                <Users className="size-5 mx-auto text-blue-500 mb-1" />
                <p className="text-xs text-muted">Mobile</p>
                <p className="text-lg font-black text-blue-500">{formatCurrency(paymentTotals.mobile)}</p>
              </div>
            </div>
          </Card>

          {/* Quick Actions */}
          <Card title="Quick Actions" className="rounded-2xl shadow-xs space-y-2">
            <Link to={PATHS.waiter.newOrder} className="block">
              <Button className="w-full justify-start gap-2">
                <Plus className="size-4" />
                <span>New Order</span>
              </Button>
            </Link>
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={() => void handleReleaseExpiredHolds()}
              disabled={releasingHolds}
            >
              <Timer className="size-4" />
              <span>{releasingHolds ? "Releasing…" : "Release Expired Holds"}</span>
            </Button>
            {holdsNotice && <p className="text-xs text-muted">{holdsNotice}</p>}
            <Link to="/waiter/payments" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <CreditCard className="size-4" />
                <span>Record Payment</span>
              </Button>
            </Link>
            <Link to="/waiter/orders" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Utensils className="size-4" />
                <span>View All Orders</span>
              </Button>
            </Link>
            <Link to="/waiter/menu" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <MapPin className="size-4" />
                <span>Check Menu Availability</span>
              </Button>
            </Link>
            <Link to="/waiter/tables" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Users className="size-4" />
                <span>Manage Table Assignments</span>
              </Button>
            </Link>
          </Card>

          {/* Recent Activity */}
          <Card title="Recent Activity" className="rounded-2xl shadow-xs">
            <div className="space-y-2 text-xs">
              {data.recentActivity && data.recentActivity.length > 0 ? (
                data.recentActivity.map((act) => (
                  <div key={act.id} className="flex justify-between items-center py-1 border-b border-border/40 text-[11px]">
                    <div>
                      <span className="font-bold text-foreground block">{act.item}</span>
                      <span className="text-muted">{act.type} by {act.user}</span>
                    </div>
                    <span className="text-[10px] text-muted font-mono">
                      {formatTimeAgo(act.time)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted py-2">No recent activity.</p>
              )}
            </div>
          </Card>
        </section>
      </div>

      {selectedOrder && (
        <OrderDetailsModal
          key={selectedOrder.id}
          order={selectedOrder}
          actorRole="WAITER"
          onClose={() => setSelectedOrder(null)}
          onSave={handleUpdateStatus}
        />
      )}
    </>
  );
}