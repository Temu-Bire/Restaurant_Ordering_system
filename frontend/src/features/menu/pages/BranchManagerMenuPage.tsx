import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Pencil,
  Power,
  X,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Card from "../../../shared/components/ui/Card";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import { useBranch } from "../../branches/hooks/useBranch";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import {
  listCategories,
  listFoods,
  mapApiFoodToFoodItem,
  setBranchFoodOverride,
  updateFoodAvailability,
  type ApiCategory,
} from "../api/menuApi";
import BranchOverrideModal from "../components/BranchOverrideModal";
import type { FoodItem } from "../types";

export default function BranchManagerMenuPage() {
  const { selectedBranch, selectedBranchId, branches, setSelectedBranchId } =
    useBranch();
  const [items, setItems] = useState<FoodItem[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [editingOverride, setEditingOverride] = useState<FoodItem | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadMenu = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [foods, cats] = await Promise.all([
        listFoods({ branchId: selectedBranchId ?? undefined }),
        listCategories(),
      ]);
      setItems(foods.map(mapApiFoodToFoodItem));
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load menu");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  async function handleToggleAvailability(food: FoodItem) {
    if (!selectedBranchId) {
      setError("No branch assigned. Select a branch first.");
      return;
    }

    const next = !(food.isManuallyAvailable ?? food.available);
    setUpdatingId(food.id);
    setError("");

    try {
      await updateFoodAvailability(food.id, next, selectedBranchId);
      setFeedback(
        `"${food.name}" marked as ${next ? "available" : "unavailable"} at ${
          selectedBranch?.name ?? "branch"
        }.`
      );
      await loadMenu();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update availability"
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleSaveOverride(data: {
    price?: number;
    isManuallyAvailable?: boolean;
  }) {
    if (!editingOverride || !selectedBranchId) return;
    await setBranchFoodOverride(editingOverride.id, selectedBranchId, data);
    setFeedback(
      `Updated branch override for "${editingOverride.name}" at ${
        selectedBranch?.name ?? "branch"
      }.`
    );
    await loadMenu();
  }

  const categoryTabs = [
    { value: "all", label: "All" },
    ...categories.map((c) => ({
      value: c.name.toLowerCase(),
      label: c.name,
    })),
  ];

  const q = search.trim().toLowerCase();
  const visible = items.filter(
    (f) =>
      (filter === "all" || f.category === filter) &&
      f.name.toLowerCase().includes(q)
  );

  const columns: Column<FoodItem>[] = [
    {
      header: "Dish",
      cell: (f) => (
        <div className="flex items-center gap-3">
          <img
            src={f.imageUrl || "/doro-wot-feast.jpg"}
            alt={f.name}
            className="size-11 shrink-0 rounded-xl border border-border object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/doro-wot-feast.jpg";
            }}
          />
          <div>
            <p className="font-bold text-foreground">{f.name}</p>
            {f.description && (
              <p className="line-clamp-1 max-w-xs text-xs text-muted">
                {f.description}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      header: "Category",
      cell: (f) => <span className="capitalize">{f.category}</span>,
    },
    {
      header: "Global Price",
      cell: (f) => (
        <span className="font-mono text-xs text-muted">
          {formatCurrency(f.globalPrice ?? f.price)}
        </span>
      ),
    },
    {
      header: "Branch Price",
      cell: (f) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-foreground">
            {formatCurrency(f.price)}
          </span>
          {f.globalPrice !== undefined && f.price !== f.globalPrice && (
            <Badge variant="admin">Override</Badge>
          )}
        </div>
      ),
    },
    {
      header: "Availability",
      cell: (f) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {f.available ? (
            <Badge variant="active">Available</Badge>
          ) : (
            <Badge variant="disabled">Unavailable</Badge>
          )}
          {f.isStockOut && <Badge variant="low">Out of Stock</Badge>}
        </div>
      ),
    },
    {
      header: "Actions",
      className: "text-right",
      cell: (f) => (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={!selectedBranchId}
            onClick={() => setEditingOverride(f)}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-primary hover:bg-surface-secondary disabled:opacity-40 transition-colors"
          >
            <Pencil className="size-3.5" />
            <span>Price & Override</span>
          </button>
          <button
            type="button"
            disabled={!selectedBranchId || updatingId === f.id}
            onClick={() => void handleToggleAvailability(f)}
            className={
              f.isManuallyAvailable ?? f.available
                ? "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-danger hover:bg-surface-secondary disabled:opacity-40 transition-colors"
                : "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-success hover:bg-surface-secondary disabled:opacity-40 transition-colors"
            }
          >
            <Power className="size-3.5" />
            <span>
              {f.isManuallyAvailable ?? f.available ? "Disable" : "Enable"}
            </span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Branch Menu & Overrides"
        description="Manage branch-specific dish prices and real-time availability"
        search={{ value: search, onChange: setSearch }}
      />

      {branches.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs">
            <Building2 className="size-4 text-primary" />
            <span className="font-semibold text-muted">Active Branch:</span>
            <span className="font-bold text-foreground">
              {selectedBranch?.name ?? "Unassigned"}
            </span>
          </div>
          {branches.length > 1 && (
            <select
              aria-label="Select Branch"
              value={selectedBranchId ?? ""}
              onChange={(e) => setSelectedBranchId(e.target.value || null)}
              className="rounded-xl border border-border bg-surface-secondary px-3 py-1.5 text-xs font-semibold text-foreground outline-none focus:border-primary"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {feedback && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-success">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback("")}
            className="hover:opacity-75"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError("")}
            className="hover:opacity-75"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="mb-5 overflow-x-auto pb-1">
        <FilterTabs
          value={filter}
          onChange={setFilter}
          tabs={categoryTabs}
        />
      </div>

      <Card className="overflow-hidden rounded-2xl shadow-xs">
        <DataTable
          columns={columns}
          data={visible}
          getRowKey={(f) => f.id}
          loading={loading}
          emptyMessage="No dishes found."
        />
      </Card>

      {editingOverride && selectedBranch && (
        <BranchOverrideModal
          food={editingOverride}
          branchName={selectedBranch.name}
          onClose={() => setEditingOverride(null)}
          onSave={handleSaveOverride}
        />
      )}
    </>
  );
}
