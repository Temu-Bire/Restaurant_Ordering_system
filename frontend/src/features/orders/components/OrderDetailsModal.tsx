import { useState, type ReactNode } from "react";
import { Utensils, ShoppingBag, Truck, CheckCircle2, Info, AlertTriangle } from "lucide-react";

import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Modal from "../../../shared/components/ui/Modal";
import Select from "../../../shared/components/ui/Select";
import type { BadgeVariant } from "../../../shared/components/ui/Badge";
import { cn } from "../../../lib/cn";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import {
  ORDER_STATUS_LABEL,
  ORDER_TYPE_LABEL,
  PAYMENT_LABEL,
  PAYMENT_STATUS_LABEL,
  statusOptions as allStatusOptions,
  statusOptionsForRole,
  type Order,
  type OrderLine,
  type OrderStatus,
} from "../types";
import { handoverOrder } from "../api/ordersApi";

interface OrderDetailsModalProps {
  order: Order;
  readOnly?: boolean;
  /** Acting user's role; filters status targets and handover (chef never hands over). */
  actorRole?: string | null;
  onClose: () => void;
  onSave?: (id: string, status: OrderStatus) => void;
  onOrderUpdated?: (updated: Order) => void;
  /** Waiter: mark a single order item as served. */
  onServeItem?: (orderId: string, itemId: string) => void;
  /** Waiter: complete the order once every item is served. */
  onCompleteOrder?: (orderId: string) => void;
}

const GRADIENTS = [
  "from-orange-400 to-orange-600",
  "from-amber-400 to-amber-600",
  "from-red-400 to-red-600",
  "from-yellow-400 to-orange-500",
];

function getGradient(name: string) {
  const code = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return GRADIENTS[code % GRADIENTS.length];
}

export default function OrderDetailsModal({
  order,
  readOnly = false,
  actorRole = null,
  onClose,
  onSave,
  onOrderUpdated,
  onServeItem,
  onCompleteOrder,
}: OrderDetailsModalProps) {
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [saving, setSaving] = useState(false);
  const [servingItem, setServingItem] = useState<string | null>(null);
  const [handoverNotes, setHandoverNotes] = useState("");
  const [handoverError, setHandoverError] = useState("");

  const itemCount = order.lines.reduce((sum, l) => sum + l.quantity, 0);
  const dateFormatted = new Date(order.date).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  async function handleQuickAdvance(targetStatus: OrderStatus) {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(order.id, targetStatus);
      setStatus(targetStatus);
    } finally {
      setSaving(false);
    }
  }

  async function handleHandover() {
    setSaving(true);
    setHandoverError("");
    try {
      const updated = await handoverOrder(order.id, handoverNotes);
      if (onOrderUpdated) {
        onOrderUpdated(updated);
      }
      if (onSave) {
        await onSave(order.id, updated.status);
      }
      setStatus(updated.status);
    } catch (err: unknown) {
      setHandoverError(err instanceof Error ? err.message : "Handover failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleServeItem(item: OrderLine) {
    if (!onServeItem) return;
    if (item.status === "served") return;
    setServingItem(item.id ?? null);
    try {
      await onServeItem(order.id, item.id!);
      const updated = order.lines.map((l) =>
        l.id === item.id ? { ...l, status: "served" } : l,
      );
      // Optimistically reflect completion if every item is now served.
      const allServed = updated.every((l) => l.status === "served");
      if (allServed && onCompleteOrder) {
        await onCompleteOrder(order.id);
        if (onOrderUpdated) {
          onOrderUpdated({ ...order, status: "completed" });
        }
        setStatus("completed");
      }
    } finally {
      setServingItem(null);
    }
  }

  function allItemsServed() {
    return order.lines.length > 0 && order.lines.every((l) => l.status === "served");
  }

  async function handleSaveStatus() {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(order.id, status);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  // Determine handover button for Staff (waiters only — chefs never hand over)
  let handoverButton: { label: ReactNode; action: () => void; variant?: "primary" | "secondary" } | null = null;
  if (!readOnly && actorRole !== "CHEF" && actorRole !== "ADMIN") {
    if (order.type === "dine-in" && (order.status === "ready" || order.status === "preparing")) {
      handoverButton = {
        label: (
          <span className="inline-flex items-center gap-1.5">
            <Utensils className="size-4" />
            <span>Confirm Served to Table</span>
          </span>
        ),
        action: () => handleHandover(),
      };
    } else if (order.type === "takeaway" && order.status === "ready") {
      handoverButton = {
        label: (
          <span className="inline-flex items-center gap-1.5">
            <ShoppingBag className="size-4" />
            <span>Confirm Customer Pickup</span>
          </span>
        ),
        action: () => handleHandover(),
      };
    } else if (order.type === "delivery") {
      if (order.status === "ready") {
        handoverButton = {
          label: (
            <span className="inline-flex items-center gap-1.5">
              <Truck className="size-4" />
              <span>Handover to Courier</span>
            </span>
          ),
          action: () => handleHandover(),
        };
      } else if (order.status === "out_for_delivery") {
        handoverButton = {
          label: (
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-4" />
              <span>Confirm Final Delivery</span>
            </span>
          ),
          action: () => handleHandover(),
        };
      }
    }
  }

  return (
    <Modal open onClose={onClose} title={readOnly ? "Order Details" : "Order Fulfillment"}>
      <div className="space-y-4 max-h-[82vh] overflow-y-auto pr-1">
        {/* Header Badges */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <p className="text-2xl font-black text-foreground">#{order.id}</p>
            <Badge variant={order.status} className="capitalize text-xs font-bold">
              {ORDER_STATUS_LABEL[order.status] ?? order.status}
            </Badge>
            <Badge
              variant={order.payment.paid ? "active" : "inactive"}
              className="text-xs font-bold"
            >
              Payment: {PAYMENT_STATUS_LABEL[order.payment.status ?? (order.payment.paid ? "paid" : "unpaid")]}
            </Badge>
          </div>
          <span className="text-xs text-muted">{formatTimeAgo(order.date)}</span>
        </div>

        {/* Customer and Order metadata */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-secondary/40 p-3.5 text-xs">
          <div>
            <span className="font-semibold text-muted block">Customer</span>
            <span className="font-bold text-foreground text-sm">
              {order.customerName || "Customer"}
            </span>
            {order.customerPhone && (
              <span className="text-muted block">{order.customerPhone}</span>
            )}
          </div>
          <div>
            <span className="font-semibold text-muted block">Order Type & Fulfillment</span>
            <span className="font-bold text-foreground text-sm uppercase">
              {ORDER_TYPE_LABEL[order.type]}
            </span>
            <span className="text-muted block">{dateFormatted}</span>
          </div>

          {/* Type specific details */}
          {order.type === "dine-in" && (
            <div className="col-span-2 border-t border-border/60 pt-2 flex items-center justify-between">
              <div>
                <span className="text-muted">Table:</span>{" "}
                <span className="font-bold text-foreground">{order.table || "Unassigned"}</span>
                {order.tableCapacity && (
                  <span className="text-muted"> ({order.tableCapacity} seats)</span>
                )}
              </div>
              {order.partySize && (
                <div>
                  <span className="text-muted">Party Size:</span>{" "}
                  <span className="font-bold text-foreground">{order.partySize} Guests</span>
                </div>
              )}
            </div>
          )}

          {order.type === "takeaway" && order.pickupInstructions && (
            <div className="col-span-2 border-t border-border/60 pt-2">
              <span className="text-muted block">Pickup Instructions:</span>
              <span className="font-semibold text-foreground">{order.pickupInstructions}</span>
            </div>
          )}

          {order.type === "delivery" && (
            <div className="col-span-2 border-t border-border/60 pt-2 space-y-1">
              <div>
                <span className="text-muted block">Delivery Address:</span>
                <span className="font-semibold text-foreground">{order.deliveryAddress || "Address provided"}</span>
              </div>
              {order.deliveryDistanceKm && (
                <div className="text-[11px] text-muted">
                  Calculated Distance: <span className="font-bold">{order.deliveryDistanceKm} km</span>
                </div>
              )}
            </div>
          )}

          {/* Payment metadata */}
          <div className="col-span-2 border-t border-border/60 pt-2 flex items-center justify-between text-[11px]">
            <div>
              <span className="text-muted">Payment:</span>{" "}
              <span className="font-bold text-foreground">
                {PAYMENT_LABEL[order.payment.method] ?? order.payment.method}
                {order.payment.method === "mobile" && order.payment.provider ? ` (${order.payment.provider})` : ""}
              </span>
            </div>
            {order.payment.transactionId && (
              <div className="font-mono text-muted">
                Ref: {order.payment.transactionId}
              </div>
            )}
          </div>
        </div>

        {/* Handover Log if completed */}
        {order.handover && (
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs space-y-1">
            <div className="flex items-center justify-between font-bold text-emerald-600 dark:text-emerald-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4 shrink-0" />
                <span>Handover Completed</span>
              </span>
              <span>{new Date(order.handover.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <p className="text-foreground">
              Handed over by: <strong>{order.handover.staffName}</strong>
            </p>
            {order.handover.notes && (
              <p className="text-muted italic">Notes: "{order.handover.notes}"</p>
            )}
          </div>
        )}

        {/* Ordered Items */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Ordered Items ({itemCount})
          </h4>
          <ul className="divide-y divide-border max-h-48 overflow-y-auto pr-1">
            {order.lines.map((line, idx) => {
              const gradient = getGradient(line.name);
              const isServed = line.status === "served";
              const isWaiter = actorRole === "WAITER" && !readOnly;
              const readyToServe = line.fulfillmentType === "READY_TO_SERVE";
              return (
                <li key={`${line.name}-${idx}`} className="flex items-center gap-3 py-2.5">
                  <div className={cn("size-8 shrink-0 rounded-lg bg-gradient-to-br", gradient)} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-foreground truncate">{line.name}</span>
                      {readyToServe ? (
                        <Badge variant="neutral" className="text-[10px]">
                          Ready-to-serve
                        </Badge>
                      ) : (
                        <Badge variant="preparing" className="text-[10px]">
                          Prepared
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-muted">
                      <span>×{line.quantity}</span>
                      <span className="hidden sm:inline">·</span>
                      <span>
                        {line.status ? (
                          <Badge
                            variant={(line.status as BadgeVariant) ?? "pending"}
                            className="text-[10px]"
                          >
                            {line.status}
                          </Badge>
                        ) : (
                          <span>pending</span>
                        )}
                      </span>
                    </div>
                    {line.review && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                        ★ {line.review.rating}
                      </span>
                    )}
                  </div>
                  <span className="w-20 text-right text-[13px] font-bold text-foreground font-mono">
                    {formatCurrency(line.price * line.quantity)}
                  </span>
                  {isWaiter && !isServed && (
                    <Button
                      size="sm"
                      disabled={servingItem === line.id}
                      onClick={() => handleServeItem(line)}
                    >
                      {servingItem === line.id ? "Serving…" : "Mark Served"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Total breakdown */}
        <div className="border-t border-border pt-3 space-y-1 text-xs">
          {order.deliveryFee !== undefined && order.deliveryFee > 0 && (
            <div className="flex justify-between text-muted">
              <span>Delivery Fee:</span>
              <span>{formatCurrency(order.deliveryFee)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm font-bold pt-1">
            <span className="text-foreground">Total Order Amount:</span>
            <span className="text-lg font-black text-primary">
              {formatCurrency(order.total)}
            </span>
          </div>
        </div>

        {/* Staff Actions vs Read-Only Admin Controls */}
        {readOnly ? (
          <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
            <span className="text-xs text-muted flex items-center gap-1.5">
              <Info className="size-3.5 text-muted shrink-0" />
              <span>Read-only view. Order fulfillment is managed by Staff.</span>
            </span>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 border-t border-border pt-3">
            {handoverError && (
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs font-semibold text-rose-500 flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0 text-rose-500" />
                <span>{handoverError}</span>
              </div>
            )}

            {/* Handover Action Card */}
            {handoverButton && (
              <div className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-bold text-foreground">Fulfillment Handover</h5>
                    <p className="text-[11px] text-muted">Record staff handover timestamp and confirmation</p>
                  </div>
                  <Button
                    size="sm"
                    disabled={saving}
                    onClick={handoverButton.action}
                    className="font-bold"
                  >
                    {handoverButton.label}
                  </Button>
                </div>

                <div className="pt-1">
                  <input
                    type="text"
                    placeholder="Optional handover notes (e.g. Courier plate 2-A3412)"
                    value={handoverNotes}
                    onChange={(e) => setHandoverNotes(e.target.value)}
                    className="w-full text-xs rounded-lg border border-border bg-surface px-2.5 py-1.5 text-foreground placeholder:text-muted focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            )}

            {/* Role-appropriate workflow progression */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {actorRole !== "CHEF" && order.status === "pending" && (
                <Button size="sm" onClick={() => handleQuickAdvance("confirmed")} disabled={saving}>
                  Confirm Order →
                </Button>
              )}
              {actorRole === "CHEF" && order.status === "confirmed" && (
                <Button size="sm" onClick={() => handleQuickAdvance("preparing")} disabled={saving}>
                  Start Preparing →
                </Button>
              )}
              {actorRole === "CHEF" && order.status === "preparing" && (
                <Button size="sm" onClick={() => handleQuickAdvance("ready")} disabled={saving}>
                  Mark as Ready →
                </Button>
              )}
              {actorRole !== "CHEF" &&
                (order.status === "served" || order.status === "picked_up" || order.status === "delivered") && (
                  <Button size="sm" onClick={() => handleQuickAdvance("completed")} disabled={saving}>
                    Mark Completed
                  </Button>
                )}
              {actorRole === "WAITER" &&
                !readOnly &&
                allItemsServed() &&
                order.status !== "completed" && (
                  <Button size="sm" onClick={() => onCompleteOrder?.(order.id)} disabled={saving}>
                    Complete Order
                  </Button>
                )}
            </div>

            {/* Manual Status change & Cancel */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
              <div className="w-48">
                <Select
                  label="Override Status"
                  value={status}
                  options={actorRole ? statusOptionsForRole(actorRole) : allStatusOptions}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                />
              </div>

              <div className="flex items-center gap-2">
                {order.status !== "cancelled" && order.status !== "completed" && (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={saving}
                    onClick={() => handleQuickAdvance("cancelled")}
                  >
                    Cancel Order
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={onClose}>
                  Close
                </Button>
                <Button size="sm" disabled={saving || status === order.status} onClick={handleSaveStatus}>
                  Save
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
