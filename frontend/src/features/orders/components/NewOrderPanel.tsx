import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Banknote, CheckCircle2, ClipboardList, Minus, Plus, Search } from "lucide-react";
import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import Select from "../../../shared/components/ui/Select";
import { listCategories, listFoods, type ApiCategory, type ApiFood } from "../../menu/api/menuApi";
import { listAvailableTables } from "../../tables/api/tablesApi";
import type { RestaurantTable } from "../../tables/types";
import { createOrder } from "../api/ordersApi";
import type { Order } from "../types";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { PATHS } from "../../../app/paths";

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40";

interface NewOrderPanelProps {
  onViewOrders: () => void;
}

export default function NewOrderPanel({ onViewOrders }: NewOrderPanelProps) {
  const navigate = useNavigate();

  const [foods, setFoods] = useState<ApiFood[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");

  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<"dine-in" | "takeaway">("dine-in");
  const [partySize, setPartySize] = useState(2);
  const [tableId, setTableId] = useState("");
  const [availableTables, setAvailableTables] = useState<RestaurantTable[]>([]);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [pickupInstructions, setPickupInstructions] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [foodList, categoryList] = await Promise.all([
          listFoods({ isAvailable: true }),
          listCategories(),
        ]);
        if (cancelled) return;
        setFoods(foodList);
        setCategories(categoryList);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load the menu");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const tables = await listAvailableTables(partySize || 1);
        if (!cancelled) setAvailableTables(tables);
      } catch {
        if (!cancelled) setAvailableTables([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [partySize]);

  useEffect(() => {
    if (tableId && !availableTables.some((t) => t.id === tableId)) {
      setTableId("");
    }
  }, [availableTables, tableId]);

  const filteredFoods = useMemo(
    () =>
      foods.filter(
        (food) =>
          (!categoryId || food.categoryId === categoryId) &&
          (!search.trim() ||
            food.name.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [foods, categoryId, search],
  );

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([foodId, quantity]) => {
          const food = foods.find((f) => f.id === foodId);
          return food ? { food, quantity } : null;
        })
        .filter((line): line is { food: ApiFood; quantity: number } => line !== null),
    [cart, foods],
  );

  const subtotal = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.food.price * line.quantity, 0),
    [cartLines],
  );

  function setQty(foodId: string, quantity: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (quantity <= 0) delete next[foodId];
      else next[foodId] = Math.min(quantity, 50);
      return next;
    });
  }

  async function submit() {
    if (submitting) return;
    setSubmitError("");
    if (cartLines.length === 0) {
      setSubmitError("Add at least one item to the order.");
      return;
    }
    if (orderType === "dine-in" && (!Number.isFinite(partySize) || partySize < 1 || partySize > 50)) {
      setSubmitError("Enter a valid number of guests (1–50).");
      return;
    }

    setSubmitting(true);
    try {
      const order = await createOrder({
        type: orderType,
        tableId: orderType === "dine-in" && tableId ? tableId : undefined,
        partySize: orderType === "dine-in" ? partySize : undefined,
        customerName: guestName.trim() || undefined,
        customerPhone: guestPhone.trim() || undefined,
        pickupInstructions:
          orderType === "takeaway" ? pickupInstructions.trim() || undefined : undefined,
        paymentMethod: "cash",
        items: cartLines.map((line) => ({
          foodId: line.food.id,
          quantity: line.quantity,
        })),
      });
      setCreatedOrder(order);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to create the order");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdOrder) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-border bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <h2 className="mt-3 text-lg font-semibold text-foreground">
          Order {createdOrder.id} created
        </h2>
        <p className="mt-1 text-sm text-muted">
          {createdOrder.type === "dine-in"
            ? `Dine-in${createdOrder.table ? ` at ${createdOrder.table}` : ""}`
            : "Takeaway"}{" "}
          · Total {formatCurrency(createdOrder.total)} · Pending payment
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={() => navigate(PATHS.waiter.payments)}>
            <Banknote className="mr-1 size-4" /> Record payment
          </Button>
          <Button variant="outline" onClick={onViewOrders}>
            <ClipboardList className="mr-1 size-4" /> View orders
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {loadError && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          Failed to load the menu: {loadError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                className={`${inputClass} pl-9`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes…"
                aria-label="Search dishes"
              />
            </div>
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              options={[
                { value: "", label: "All categories" },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>

          {loading ? (
            <p className="py-10 text-center text-muted">Loading menu…</p>
          ) : filteredFoods.length === 0 ? (
            <p className="py-10 text-center text-muted">No available dishes match.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {filteredFoods.map((food) => {
                const qty = cart[food.id] ?? 0;
                return (
                  <li key={food.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{food.name}</p>
                      <p className="text-xs text-muted">
                        {food.category?.name} · {formatCurrency(food.price)}
                        {food.availableQuantity != null && ` · ${food.availableQuantity} left`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Remove one ${food.name}`}
                        onClick={() => setQty(food.id, qty - 1)}
                        disabled={qty === 0}
                        className="inline-flex size-7 items-center justify-center rounded-lg border border-border text-foreground disabled:opacity-40"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-semibold text-foreground">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add one ${food.name}`}
                        onClick={() => setQty(food.id, qty + 1)}
                        className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">Order details</h2>

          <label className="mb-1 block text-xs font-medium text-muted" htmlFor="new-order-type">
            Order type
          </label>
          <Select
            id="new-order-type"
            value={orderType}
            onChange={(e) => setOrderType(e.target.value as "dine-in" | "takeaway")}
            options={[
              { value: "dine-in", label: "Dine-in" },
              { value: "takeaway", label: "Takeaway" },
            ]}
          />

          {orderType === "dine-in" ? (
            <>
              <label className="mb-1 mt-4 block text-xs font-medium text-muted" htmlFor="new-order-guests">
                Guests
              </label>
              <input
                id="new-order-guests"
                className={inputClass}
                type="number"
                min={1}
                max={50}
                value={partySize}
                onChange={(e) => setPartySize(Number(e.target.value))}
              />
              <label className="mb-1 mt-4 block text-xs font-medium text-muted" htmlFor="new-order-table">
                Table
              </label>
              <Select
                id="new-order-table"
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                options={[
                  { value: "", label: "Auto-assign smallest suitable table" },
                  ...availableTables.map((t) => ({
                    value: t.id,
                    label: `${t.name} (seats ${t.seats})`,
                  })),
                ]}
              />
              <p className="mt-1 text-xs text-muted">
                Leave on auto-assign and the system picks the smallest free table and reserves
                it for this order.
              </p>
            </>
          ) : (
            <>
              <label
                className="mb-1 mt-4 block text-xs font-medium text-muted"
                htmlFor="new-order-pickup"
              >
                Pickup instructions (optional)
              </label>
              <input
                id="new-order-pickup"
                className={inputClass}
                value={pickupInstructions}
                onChange={(e) => setPickupInstructions(e.target.value)}
                placeholder="e.g. Call when ready"
              />
            </>
          )}

          <div className="mt-4">
            <Input
              label="Guest name (optional)"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Walk-in guest"
            />
          </div>
          <div className="mt-3">
            <Input
              label="Guest phone (optional)"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="+251 …"
            />
          </div>

          <div className="mt-5 border-t border-border pt-3">
            {cartLines.length === 0 ? (
              <p className="text-sm text-muted">No items yet.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {cartLines.map((line) => (
                  <li key={line.food.id} className="flex justify-between text-foreground">
                    <span>
                      {line.quantity} × {line.food.name}
                    </span>
                    <span>{formatCurrency(line.food.price * line.quantity)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex justify-between text-sm font-semibold text-foreground">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <p className="mt-1 text-xs text-muted">
              Tax is calculated by the server when the order is placed.
            </p>
          </div>

          {submitError && <p className="mt-3 text-sm text-rose-600">{submitError}</p>}

          <Button className="mt-4 w-full" onClick={() => void submit()} disabled={submitting || loading}>
            {submitting ? "Creating…" : "Create order"}
          </Button>
          <p className="mt-2 text-center text-xs text-muted">
            Prefer browsing the menu?{" "}
            <Link className="font-medium text-primary hover:underline" to={PATHS.waiter.menu}>
              Open menu &amp; availability
            </Link>
          </p>
        </aside>
      </div>
    </>
  );
}
