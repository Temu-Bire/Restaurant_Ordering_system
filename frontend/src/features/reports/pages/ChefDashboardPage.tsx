import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Zap,
  Flame,
  Utensils,
  Truck,
  CheckCircle2,
  AlertTriangle,
  X,
  Check,
  Package,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import OrderDetailsModal from "../../orders/components/OrderDetailsModal";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { updateOrderStatus } from "../../orders/api/ordersApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import type { Order, OrderStatus } from "../../orders/types";

export default function ChefDashboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [filterStatus, setFilterStatus] = useState<OrderStatus | "all">("all");

  async function loadDashboard() {
    try {
      const res = await getStaffDashboard();
      setLoadError("");
      setData(res);
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load dashboard");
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

  const stockAlerts = data.stockAlerts ?? {
    lowStock: [],
    outOfStock: [],
  };

  // Filter orders by status for kitchen view
  const getKitchenOrders = () => {
    const allOrders = [
      ...(data.orders?.preparing || []).map((o) => ({ ...o, kitchenStatus: "preparing" as OrderStatus })),
      ...(data.orders?.ready || []).map((o) => ({ ...o, kitchenStatus: "ready" as OrderStatus })),
      ...(data.orders?.outForDelivery || []).map((o) => ({ ...o, kitchenStatus: "out_for_delivery" as OrderStatus })),
    ];

    if (filterStatus === "all") return allOrders;
    return allOrders.filter((o) => o.kitchenStatus === filterStatus);
  };

  const kitchenOrders = getKitchenOrders();

  const statusFilters: { value: OrderStatus | "all"; label: string; icon: React.ReactNode; count: number }[] = [
    { value: "all", label: "All Tickets", icon: <Package className="size-4" />, count: kitchenOrders.length },
    { value: "preparing", label: "Preparing", icon: <Flame className="size-4" />, count: data.orders?.preparing?.length || 0 },
    { value: "ready", label: "Ready", icon: <CheckCircle2 className="size-4" />, count: data.orders?.ready?.length || 0 },
    { value: "out_for_delivery", label: "For Handover", icon: <Truck className="size-4" />, count: data.orders?.outForDelivery?.length || 0 },
  ];

  return (
    <>
      <PageHeader
        title="Kitchen Dashboard"
        description={`Live ticket management & prep queue · ${today}`}
      />

      {/* Stock Alerts Notice for Kitchen */}
      {(stockAlerts.outOfStock.length > 0 || stockAlerts.lowStock.length > 0) && (
        <div className="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs font-semibold text-amber-700 dark:text-amber-400 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-bold">Kitchen Supply Notice: </span>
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
          <Link to="/staff/inventory" className="text-xs font-bold underline">
            Record Receiving / Stock →
          </Link>
        </div>
      )}

      {/* Kitchen KPI Cards */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 mb-6">
        <StatCard
          label="New Tickets"
          value={counts.actionRequired}
          tone="primary"
          icon={<Zap className="size-5" />}
        />
        <StatCard
          label="In Preparation"
          value={counts.preparing}
          tone="purple"
          icon={<Flame className="size-5" />}
        />
        <StatCard
          label="Ready for Pickup"
          value={counts.readyForServingOrPickup}
          tone="info"
          icon={<CheckCircle2 className="size-5" />}
        />
        <StatCard
          label="Awaiting Handover"
          value={counts.awaitingDeliveryHandover}
          tone="primary"
          icon={<Truck className="size-5" />}
        />
        <StatCard
          label="Completed Today"
          value={counts.completedToday}
          tone="success"
          icon={<Utensils className="size-5" />}
        />
      </div>

      {/* Kitchen Ticket Filters */}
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
            {filter.icon}
            <span>{filter.label}</span>
            <span className="size-4 rounded-full bg-primary/20 text-primary text-[10px] flex items-center justify-center font-bold">
              {filter.count}
            </span>
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {/* Kitchen Ticket Queue */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">Kitchen Ticket Queue</h2>
            <Link
              to="/chef/tickets"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Full Ticket View →
            </Link>
          </div>

          <div className="space-y-3">
            {kitchenOrders.length === 0 ? (
              <Card className="py-12 text-center text-sm text-muted rounded-2xl">
                No kitchen tickets at the moment.
              </Card>
            ) : (
              kitchenOrders.map((order) => (
                <Card
                  key={order.id}
                  className="rounded-xl shadow-xs border-l-4 border-primary transition-all hover:shadow-sm"
                >
                  <div className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-bold text-foreground">#{order.id}</span>
                        <Badge variant={order.kitchenStatus === "preparing" ? "preparing" : order.kitchenStatus === "ready" ? "ready" : "neutral"} className="text-xs font-bold">
                          {order.kitchenStatus}
                        </Badge>
                        <span className="text-xs text-muted">
                          {order.table ? `Table ${order.table}` : order.type}
                        </span>
                        <span className="text-[10px] text-muted font-mono">
                          {formatTimeAgo(order.date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {order.kitchenStatus === "preparing" && (
                            <Button
                             size="sm"
                             variant="primary"
                             onClick={() => handleUpdateStatus(order.id, "ready")}
                             className="inline-flex items-center gap-1.5"
                           >
                             <Check className="size-3.5" />
                             <span>Mark Ready</span>
                           </Button>
                        )}
                        {order.kitchenStatus === "ready" && order.type !== "delivery" && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleUpdateStatus(order.id, "served")}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Utensils className="size-3.5" />
                            <span>Mark Served</span>
                          </Button>
                        )}
                        {order.kitchenStatus === "ready" && order.type === "delivery" && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleUpdateStatus(order.id, "out_for_delivery")}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Truck className="size-3.5" />
                            <span>Handover</span>
                          </Button>
                        )}
                        {order.kitchenStatus === "delivered" && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleUpdateStatus(order.id, "delivered")}
                            className="inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="size-3.5" />
                            <span>Delivered</span>
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedOrder(order)}
                          className="text-xs"
                        >
                          View
                        </Button>
                      </div>
                    </div>

                    {/* Order Items */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {order.lines.map((line) => (
                        <div
                          key={`${order.id}-${line.foodId}`}
                          className="flex items-center justify-between py-1.5 border-b border-border/50"
                        >
                          <span className="font-medium text-foreground truncate pr-2">
                            {line.name} × {line.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </section>

        {/* Quick Stats Sidebar */}
        <section>
          <Card title="Kitchen Performance" className="rounded-2xl shadow-xs space-y-4">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-primary/10 p-3">
                <p className="text-xs text-muted">Avg Prep Time</p>
                <p className="text-lg font-black text-primary">~12 min</p>
              </div>
              <div className="rounded-lg bg-success/10 p-3">
                <p className="text-xs text-muted">On-Time Rate</p>
                <p className="text-lg font-black text-success">94%</p>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted mb-2">
                Priority Items (Low Stock)
              </h4>
              {stockAlerts.outOfStock.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {stockAlerts.outOfStock.slice(0, 3).map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-rose-500">
                      <span className="font-bold truncate max-w-[140px] inline-flex items-center gap-1.5">
                        <X className="size-3.5 shrink-0" />
                        <span>{item.name}</span>
                      </span>
                      <span className="font-bold">OUT</span>
                    </li>
                  ))}
                </ul>
              ) : stockAlerts.lowStock.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {stockAlerts.lowStock.slice(0, 3).map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                      <span className="font-semibold truncate max-w-[140px] inline-flex items-center gap-1.5">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        <span>{item.name}</span>
                      </span>
                      <span>{item.stock} / {item.min} {item.unit}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">All ingredients well stocked ✓</p>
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