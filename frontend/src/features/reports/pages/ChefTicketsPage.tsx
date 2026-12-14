import { useState, useEffect } from "react";
import {
  Flame,
  CheckCircle2,
  Truck,
  Utensils,
  Check,
  Package,
  RefreshCw,
  Bell,
  ChefHat,
  Timer,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import OrderDetailsModal from "../../orders/components/OrderDetailsModal";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { updateOrderStatus } from "../../orders/api/ordersApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import type { Order, OrderStatus } from "../../orders/types";

type KitchenStatus = "preparing" | "ready" | "outForDelivery" | "all";

export default function ChefTicketsPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [filterStatus, setFilterStatus] = useState<KitchenStatus>("all");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  async function loadDashboard() {
    try {
      const res = await getStaffDashboard();
      setLoadError("");
      setData(res);
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load tickets");
    }
  }

  useEffect(() => {
    void loadDashboard();
    if (autoRefresh) {
      const interval = setInterval(() => {
        void loadDashboard();
      }, 10000);
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  // Play notification sound for new tickets
  useEffect(() => {
    if (soundEnabled && data?.orders?.preparing) {
      // Could play a sound here for new tickets
    }
  }, [data?.orders?.preparing?.length, soundEnabled]);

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
          <p className="text-sm font-semibold text-rose-500">Failed to load tickets: {loadError}</p>
          <Button size="sm" onClick={() => void loadDashboard()}>Retry</Button>
        </div>
      );
    }
    return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  }

  // Transform orders into kitchen tickets
  const getKitchenTickets = () => {
    const tickets: Array<{
      order: Order;
      kitchenStatus: KitchenStatus;
      priority: number;
      prepTime: string;
    }> = [];

    // Preparing orders
    (data.orders?.preparing || []).forEach((order) => {
      tickets.push({
        order,
        kitchenStatus: "preparing",
        priority: order.type === "delivery" ? 1 : 2,
        prepTime: calculatePrepTime(order.date),
      });
    });

    // Ready orders
    (data.orders?.ready || []).forEach((order) => {
      tickets.push({
        order,
        kitchenStatus: "ready",
        priority: order.type === "delivery" ? 1 : 2,
        prepTime: calculatePrepTime(order.date),
      });
    });

    // Out for delivery orders
    (data.orders?.outForDelivery || []).forEach((order) => {
      tickets.push({
        order,
        kitchenStatus: "outForDelivery",
        priority: 1,
        prepTime: calculatePrepTime(order.date),
      });
    });

    // Sort by priority and time
    return tickets.sort((a, b) => a.priority - b.priority || new Date(a.order.date).getTime() - new Date(b.order.date).getTime());
  };

  function calculatePrepTime(orderDate: string): string {
    const diff = Date.now() - new Date(orderDate).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `${hours}h ${mins % 60}m ago`;
  }

  const tickets = getKitchenTickets();
  const filteredTickets = filterStatus === "all" ? tickets : tickets.filter((t) => t.kitchenStatus === filterStatus);

  const statusCounts = {
    preparing: tickets.filter((t) => t.kitchenStatus === "preparing").length,
    ready: tickets.filter((t) => t.kitchenStatus === "ready").length,
    outForDelivery: tickets.filter((t) => t.kitchenStatus === "outForDelivery").length,
    all: tickets.length,
  };

  return (
    <>
      <PageHeader
        title="Kitchen Tickets"
        description={`Live order queue & preparation management · ${today}`}
      />

      {/* Header Controls */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 bg-surface-secondary rounded-lg p-1" role="group" aria-label="Ticket status filters">
            {([
              { value: "all", label: "All", icon: <Package className="size-3.5" /> },
              { value: "preparing", label: "Preparing", icon: <Flame className="size-3.5" /> },
              { value: "ready", label: "Ready", icon: <CheckCircle2 className="size-3.5" /> },
              { value: "outForDelivery", label: "Handover", icon: <Truck className="size-3.5" /> },
            ] as const).map((filter) => (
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
                {filter.icon}
                <span>{filter.label}</span>
                <span className="size-4.5 rounded-full bg-primary/20 text-primary text-[10px] flex items-center justify-center font-bold">
                  {statusCounts[filter.value as keyof typeof statusCounts]}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={autoRefresh ? "secondary" : "outline"}
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className="inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`size-4 ${autoRefresh ? "animate-spin" : ""}`} />
            <span>{autoRefresh ? "Auto Refresh" : "Manual Refresh"}</span>
          </Button>
          <Button
            variant={soundEnabled ? "secondary" : "outline"}
            size="sm"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="inline-flex items-center gap-1.5"
          >
            <Bell className="size-4" />
            <span>{soundEnabled ? "Sound On" : "Sound Off"}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5"
            disabled={autoRefresh}
          >
            <RefreshCw className="size-4" />
            <span>Refresh Now</span>
          </Button>
        </div>
      </div>

      {/* Ticket Queue */}
      <div className="space-y-4">
        {filteredTickets.length === 0 ? (
          <Card className="py-16 text-center rounded-2xl shadow-xs">
            <ChefHat className="size-16 mx-auto text-muted/30 mb-4" />
            <h3 className="text-lg font-bold text-foreground mb-1">
              {filterStatus === "all" ? "No Tickets in Queue" : `No ${filterStatus} Tickets`}
            </h3>
            <p className="text-sm text-muted">
              {filterStatus === "all"
                ? "All caught up! New orders will appear here automatically."
                : `No tickets with status "${filterStatus}" at the moment.`}
            </p>
          </Card>
        ) : (
          filteredTickets.map((ticket) => (
            <Card
              key={ticket.order.id}
              className={`rounded-xl shadow-xs border-l-4 transition-all hover:shadow-sm ${
                ticket.kitchenStatus === "preparing"
                  ? "border-primary"
                  : ticket.kitchenStatus === "ready"
                  ? "border-emerald-500"
                  : "border-blue-500"
              }`}
            >
              <div className="p-4">
                {/* Ticket Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-foreground">#{ticket.order.id}</span>
                      <Badge
                        variant={
                          ticket.kitchenStatus === "preparing"
                            ? "preparing"
                            : ticket.kitchenStatus === "ready"
                            ? "ready"
                            : "neutral"
                        }
                        className="text-xs font-bold"
                      >
                        {ticket.kitchenStatus}
                      </Badge>
                      {ticket.order.type === "delivery" && (
                        <Badge variant="neutral" className="text-[10px] font-bold">
                          <Truck className="size-2.5 mr-0.5" />
                          Delivery
                        </Badge>
                      )}
                      {ticket.order.type === "takeaway" && (
                        <Badge variant="neutral" className="text-[10px] font-bold">
                          <Package className="size-2.5 mr-0.5" />
                          Takeaway
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted">
                      {ticket.order.table && (
                        <span className="inline-flex items-center gap-1 font-medium text-foreground">
                          <Utensils className="size-3.5 text-primary" />
                          Table {ticket.order.table}
                        </span>
                      )}
                      <span className="font-mono">{ticket.prepTime}</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {ticket.kitchenStatus === "preparing" && (
                      <>
                         <Button
                           size="sm"
                           variant="primary"
                           onClick={() => handleUpdateStatus(ticket.order.id, "ready")}
                           className="inline-flex items-center gap-1.5 whitespace-nowrap"
                         >
                          <Check className="size-3.5" />
                          <span>Mark Ready</span>
                        </Button>
                      </>
                    )}
                    {ticket.kitchenStatus === "ready" && ticket.order.type !== "delivery" && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleUpdateStatus(ticket.order.id, "served")}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Utensils className="size-3.5" />
                          <span>Mark Served</span>
                        </Button>
                      </>
                    )}
                    {ticket.kitchenStatus === "ready" && ticket.order.type === "delivery" && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleUpdateStatus(ticket.order.id, "out_for_delivery")}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Truck className="size-3.5" />
                          <span>Handover</span>
                        </Button>
                      </>
                    )}
                    {ticket.kitchenStatus === "outForDelivery" && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleUpdateStatus(ticket.order.id, "delivered")}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <CheckCircle2 className="size-3.5" />
                          <span>Delivered</span>
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedOrder(ticket.order)}
                      className="text-xs whitespace-nowrap"
                    >
                      Details
                    </Button>
                  </div>
                </div>

                {/* Order Items - Kitchen View */}
                <div className="space-y-2">
                  {ticket.order.lines.map((line) => (
                    <div
                      key={`${ticket.order.id}-${line.foodId}`}
                      className="flex items-center justify-between py-2 border-b border-border/50"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <span className="font-bold text-primary text-sm">{line.quantity}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{line.name}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted">
                        <Timer className="size-3.5" />
                        <span>{ticket.prepTime}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Ticket Footer - Order Summary */}
                <div className="mt-3 pt-3 border-t border-border/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-4 text-muted">
                    <span className="font-medium">Total: {ticket.order.lines.reduce((s, l) => s + l.quantity, 0)} items</span>
                    <span className="font-mono font-bold text-foreground">{ticket.order.total.toFixed(2)} ETB</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedOrder(ticket.order)}
                      className="text-xs"
                    >
                      View Full Order
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))
        )}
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