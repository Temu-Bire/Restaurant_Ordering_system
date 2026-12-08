import { useSearchParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { Building2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import FoodCard from "../components/FoodCard";
import CustomerFoodModal from "../components/CustomerFoodModal";
import type { FoodItem } from "../types";
import { useCart } from "../../cart/hooks/useCart";
import { useBranch } from "../../branches/hooks/useBranch";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { listFoods, listCategories, mapApiFoodToFoodItem, type ApiCategory } from "../api/menuApi";

export default function MenuPage() {
  const { addItem } = useCart();
  const { t } = useTranslation();
  const { branches, selectedBranchId, setSelectedBranchId } = useBranch();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<FoodItem[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listFoods({ branchId: selectedBranchId ?? undefined }),
      listCategories(),
    ])
      .then(([foods, cats]) => {
        setItems(foods.map(mapApiFoodToFoodItem));
        setCategories(cats.filter((c) => c.isActive !== false));
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedBranchId]);

  const tabs = [
    { value: "all", label: t("all") },
    ...categories.map((c) => ({ value: c.name.toLowerCase(), label: c.name })),
  ];

  const raw = (params.get("category") ?? "").toLowerCase();
  const filter = tabs.some((c) => c.value === raw) ? raw : "all";

  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();

  const visible = items.filter(
    (f) =>
      (filter === "all" || f.category.toLowerCase() === filter) &&
      f.name.toLowerCase().includes(q)
  );

  return (
    <>
      <PageHeader
        title={t("navMenu")}
        description={t("chooseFromCategories")}
        search={{ value: search, onChange: setSearch }}
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="overflow-x-auto pb-1">
          <FilterTabs
            tabs={tabs}
            value={filter}
            onChange={(v) => setParams(v === "all" ? {} : { category: v })}
          />
        </div>

        {branches.length > 0 && (
          <label className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground shadow-xs">
            <Building2 className="size-4 text-primary" />
            <span className="text-muted">Branch:</span>
            <select
              aria-label="Select Branch"
              value={selectedBranchId ?? ""}
              onChange={(e) => setSelectedBranchId(e.target.value || null)}
              className="bg-transparent font-bold text-foreground outline-none"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-muted">{t("loading")}</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((food) => (
            <FoodCard
              key={food.id}
              food={food}
              onAdd={addItem}
              onViewDetails={setSelectedFood}
            />
          ))}

          {visible.length === 0 && (
            <div className="col-span-full rounded-2xl border border-border bg-surface py-12 text-center text-muted">
              <p className="text-base font-medium">{t("noDishesFound")}</p>
            </div>
          )}
        </div>
      )}

      {selectedFood && (
        <CustomerFoodModal
          food={selectedFood}
          onClose={() => setSelectedFood(null)}
          onAdd={addItem}
        />
      )}
    </>
  );
}
