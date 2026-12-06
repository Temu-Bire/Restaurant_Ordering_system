import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Zap, Receipt, CreditCard, Banknote, Utensils, Truck, CheckCircle2, AlertTriangle, Users, Package } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import OrderRow from "../../orders/components/OrderRow";
import OrderDetailsModal from "../../orders/components/OrderDetailsModal";
import StaffAvailabilityControls from "../../menu/components/StaffAvailabilityControls";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { updateOrderStatus } from "../../orders/api/ordersApi";
import { updateTableStatus } from "../../tables/api/tablesApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import type { Order, OrderStatus } from "../../orders/types";

export default function CashierDashboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [tableNotice, setTableNotice] = useState("");

  async function loadDashboard() {
    try {
      const res = await getStaffDashboard();
      setData(res);
    } catch (err) {
      console.error(err);
    }
  }

  useEffect(() => {
    void loadDashboard();
    const interval = setInterval(() => {
      void loadDashboard();
    }, 10000);
    return () => clearInterval(interval);
  }, []);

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

  if (!data) return <p className="py-10 text-center text-muted">{t("loading")}</p>;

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

  return (
    <>
      <PageHeader
        title="Cashier Dashboard"
        description={`Order & payment dispatch center · ${today}`}
      />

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
          <Link to="/cashier/menu" className="text-xs font-bold underline">
            Update Availability →
          </Link>
        </div>
      )}

      {/* Cashier KPI Cards - Focus on Orders & Payments */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 mb-6">
        <StatCard
          label="Action Required"
          value={counts.actionRequired}
          tone="primary"
          icon={<Zap className="size-5" />}
        />
        <StatCard
          label="In Kitchen"
          value={counts.preparing}
          tone="purple"
          icon={<Utensils className="size-5" />}
        />
        <StatCard
          label="Ready for Pickup"
          value={counts.readyForServingOrPickup}
          tone="info"
          icon={<CheckCircle2 className="size-5" />}
        />
        <StatCard
          label="Awaiting Delivery"
          value={counts.awaitingDeliveryHandover}
          tone="primary"
          icon={<Truck className="size-5" />}
        />
        <StatCard
          label="Completed Today"
          value={counts.completedToday}
          tone="success"
          icon={<Receipt className="size-5" />}
        />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left Column: Orders Requiring Action */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">Orders Requiring Action</h2>
            <Link
              to="/cashier/orders"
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

        {/* Right Column: Tables, Menu Availability & Quick Stats */}
        <section className="space-y-6">
          {/* Floor & Table Status Card */}
          <Card
            title="Floor Tables & Turnaround"
            action={
              <Link to="/cashier/tables" className="text-xs font-semibold text-primary hover:underline">
                Table View →
              </Link>
            }
            className="rounded-2xl shadow-xs space-y-3"
          >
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

            {/* Quick table turn actions */}
            <div className="space-y-1.5 border-t border-border pt-3">
              <span className="text-[11px] font-bold uppercase text-muted block">
                Quick Table Clearing
              </span>
              {tables.list && tables.list.filter((t) => t.status === "occupied" || t.status === "cleaning").length > 0 ? (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {tables.list
                    .filter((t) => t.status === "occupied" || t.status === "cleaning")
                    .slice(0, 5)
                    .map((tbl) => (
                      <div
                        key={tbl.id}
                        className="flex items-center justify-between text-xs py-1 border-b border-border/40"
                      >
                        <span className="font-bold text-foreground">
                          {tbl.name} ({tbl.seats}s)
                        </span>
                        {tbl.status === "occupied" && (
                          <button
                            type="button"
                            onClick={() => handleQuickTableAction(tbl.id, "cleaning")}
                            className="inline-flex items-center gap-1 rounded bg-blue-600 hover:bg-blue-700 text-white px-2 py-0.5 text-[10px] font-bold"
                          >
                            <Zap className="size-3" />
                            <span>Mark Cleaning</span>
                          </button>
                        )}
                        {tbl.status === "cleaning" && (
                          <button
                            type="button"
                            onClick={() => handleQuickTableAction(tbl.id, "available")}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 text-[10px] font-bold"
                          >
                            <CheckCircle2 className="size-3" />
                            <span>Mark Available</span>
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-[11px] text-muted">All tables are clean and available.</p>
              )}
            </div>
          </Card>

          {/* Quick Menu Food Availability Switcher */}
          <StaffAvailabilityControls />

          {/* Payment Quick Stats */}
          <Card title="Today's Payment Summary" className="rounded-2xl shadow-xs">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg bg-surface-secondary p-3">
                <CreditCard className="size-5 mx-auto text-primary mb-1" />
                <p className="text-xs text-muted">Card</p>
                <p className="text-lg font-black text-primary">—</p>
              </div>
              <div className="rounded-lg bg-surface-secondary p-3">
                <Banknote className="size-5 mx-auto text-emerald-500 mb-1" />
                <p className="text-xs text-muted">Cash</p>
                <p className="text-lg font-black text-emerald-500">—</p>
              </div>
              <div className="rounded-lg bg-surface-secondary p-3">
                <Users className="size-5 mx-auto text-blue-500 mb-1" />
                <p className="text-xs text-muted">Mobile</p>
                <p className="text-lg font-black text-blue-500">—</p>
              </div>
            </div>
          </Card>

          {/* Recent Operational Activity */}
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
          onClose={() => setSelectedOrder(null)}
          onSave={handleUpdateStatus}
        />
      )}
    </>
  );
}