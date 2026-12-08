import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Building2,
  Camera,
  CheckCircle2,
  FolderCog,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import Checkbox from "../../../shared/components/ui/Checkbox";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import Input from "../../../shared/components/ui/Input";
import Modal from "../../../shared/components/ui/Modal";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { useBranch } from "../../branches/hooks/useBranch";
import {
  createCategory,
  createFood,
  deleteCategory,
  deleteFood as apiDeleteFood,
  listCategories,
  listFoods,
  mapApiFoodToFoodItem,
  setBranchFoodOverride,
  updateCategory,
  updateFood,
  uploadFoodImage,
  type ApiCategory,
} from "../api/menuApi";
import BranchOverrideModal from "../components/BranchOverrideModal";
import FoodFormModal, { type FoodFormData } from "../components/FoodForm";
import type { FoodItem } from "../types";

/* ---------- Category Management Modal (Create, Edit, Reorder, Delete Categories) ---------- */
interface ManageCategoriesModalProps {
  categories: ApiCategory[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

function ManageCategoriesModal({
  categories,
  onClose,
  onRefresh,
}: ManageCategoriesModalProps) {
  const [editingCat, setEditingCat] = useState<ApiCategory | null>(null);
  const [name, setName] = useState("");
  const [orderIndex, setOrderIndex] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [newName, setNewName] = useState("");
  const [newOrderIndex, setNewOrderIndex] = useState("0");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deletingCat, setDeletingCat] = useState<ApiCategory | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const label = newName.trim();
    if (!label) return setError("Category name is required");
    if (categories.some((c) => c.name.toLowerCase() === label.toLowerCase())) {
      return setError("That category already exists");
    }

    const parsedOrder = Number(newOrderIndex);
    if (Number.isNaN(parsedOrder) || parsedOrder < 0) {
      return setError("Sort order must be 0 or greater");
    }

    try {
      setLoading(true);
      setError("");
      await createCategory({ name: label, orderIndex: parsedOrder });
      setNewName("");
      setNewOrderIndex("0");
      setSuccess(`Category "${label}" created successfully.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create category"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdate(e: FormEvent) {
    e.preventDefault();
    if (!editingCat) return;
    const label = name.trim();
    if (!label) return setError("Category name is required");
    if (
      categories.some(
        (c) =>
          c.id !== editingCat.id &&
          c.name.toLowerCase() === label.toLowerCase()
      )
    ) {
      return setError("That category name already exists");
    }

    const parsedOrder = Number(orderIndex);
    if (Number.isNaN(parsedOrder) || parsedOrder < 0) {
      return setError("Sort order must be 0 or greater");
    }

    try {
      setLoading(true);
      setError("");
      await updateCategory(editingCat.id, {
        name: label,
        orderIndex: parsedOrder,
        isActive,
      });
      setEditingCat(null);
      setName("");
      setSuccess(`Category updated to "${label}".`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update category"
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(category: ApiCategory) {
    try {
      setLoading(true);
      setError("");
      await deleteCategory(category.id);
      setSuccess(`Category "${category.name}" deleted.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Cannot delete category with existing menu items"
      );
    } finally {
      setLoading(false);
      setDeletingCat(null);
    }
  }

  return (
    <>
      <Modal open onClose={onClose} title="Manage Categories">
        <div className="space-y-6">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-danger">
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-success">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Add new category form */}
          <form onSubmit={handleCreate} className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
              Add New Category
            </h4>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[180px] flex-1">
                <Input
                  id="new-category"
                  label="Category Name"
                  placeholder="e.g. Traditional Stews"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setError("");
                  }}
                />
              </div>
              <div className="w-24">
                <Input
                  id="new-category-order"
                  label="Order"
                  type="number"
                  min="0"
                  value={newOrderIndex}
                  onChange={(e) => setNewOrderIndex(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={loading || !newName.trim()}>
                Add
              </Button>
            </div>
          </form>

          {/* Category list */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted">
              Existing Categories ({categories.length})
            </h4>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-surface-secondary/50 px-3.5 py-2.5"
                >
                  {editingCat?.id === c.id ? (
                    <form
                      onSubmit={handleUpdate}
                      className="flex flex-1 flex-wrap items-center gap-2"
                    >
                      <div className="min-w-[140px] flex-1">
                        <Input
                          id={`edit-${c.id}`}
                          label="Name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="py-1 text-xs"
                        />
                      </div>
                      <div className="w-20">
                        <Input
                          id={`edit-order-${c.id}`}
                          label="Order"
                          type="number"
                          min="0"
                          value={orderIndex}
                          onChange={(e) => setOrderIndex(e.target.value)}
                          className="py-1 text-xs"
                        />
                      </div>
                      <Checkbox
                        label="Active"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                      />
                      <Button
                        size="sm"
                        type="submit"
                        disabled={loading || !name.trim()}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        type="button"
                        onClick={() => {
                          setEditingCat(null);
                          setName("");
                        }}
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {c.name}
                        </span>
                        <span className="text-[11px] text-muted">
                          #{c.orderIndex ?? 0}
                        </span>
                        {c.isActive === false && (
                          <Badge variant="inactive">Inactive</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCat(c);
                            setName(c.name);
                            setOrderIndex(String(c.orderIndex ?? 0));
                            setIsActive(c.isActive ?? true);
                            setError("");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg p-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-foreground"
                          title="Edit Category"
                        >
                          <Pencil className="size-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingCat(c)}
                          className="inline-flex items-center gap-1 rounded-lg p-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-danger"
                          title="Delete Category"
                        >
                          <Trash2 className="size-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end border-t border-border pt-2">
            <Button variant="secondary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Modal>

      {deletingCat && (
        <ConfirmDialog
          title="Delete Category"
          message={`Are you sure you want to delete category "${deletingCat.name}"? If dishes belong to it, you must reassign or remove them first.`}
          onConfirm={() => handleDelete(deletingCat)}
          onCancel={() => setDeletingCat(null)}
        />
      )}
    </>
  );
}

/* ---------- Admin / HQ Menu Management Page ---------- */
interface MenuManagementPageProps {
  title?: string;
  description?: string;
}

export default function MenuManagementPage({
  title,
  description,
}: MenuManagementPageProps) {
  const { t } = useTranslation();
  const { branches } = useBranch();
  const [branchViewId, setBranchViewId] = useState<string>("");
  const [items, setItems] = useState<FoodItem[]>([]);
  const [apiCategories, setApiCategories] = useState<ApiCategory[]>([]);
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<FoodItem | "new" | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<FoodItem | null>(null);
  const [managingCategories, setManagingCategories] = useState(false);
  const [search, setSearch] = useState("");
  const [toDelete, setToDelete] = useState<FoodItem | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const loadData = useCallback(async () => {
    try {
      setErrorMessage("");
      const [foods, cats] = await Promise.all([
        listFoods({ branchId: branchViewId || undefined }),
        listCategories(),
      ]);
      setItems(foods.map(mapApiFoodToFoodItem));
      setApiCategories(cats);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load menu data"
      );
    }
  }, [branchViewId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = apiCategories.map((c) => ({
    value: c.name.toLowerCase(),
    label: c.name,
  }));

  const categoryLabel = (value: string) =>
    categories.find(
      (c) => c.value === value || c.label.toLowerCase() === value
    )?.label ?? value;

  async function handleDirectUpload(foodId: string, file: File) {
    try {
      setErrorMessage("");
      await uploadFoodImage(foodId, file);
      setFeedbackMessage("Image updated successfully.");
      await loadData();
    } catch (err) {
      console.error("Direct image upload failed:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to upload image"
      );
    }
  }

  async function saveFood(data: FoodFormData) {
    const { image, ...fields } = data;
    const matchedCat = apiCategories.find(
      (c) =>
        c.name.toLowerCase() === fields.category.toLowerCase() ||
        c.name.toLowerCase().replace(/\s+/g, "-") ===
          fields.category.toLowerCase()
    );
    const categoryId = matchedCat?.id ?? apiCategories[0]?.id ?? "";

    try {
      setErrorMessage("");
      let targetId: string | null =
        editing && editing !== "new" ? editing.id : null;
      if (editing && editing !== "new") {
        await updateFood(editing.id, {
          name: fields.name,
          description: fields.description,
          price: fields.price,
          categoryId,
        });
        setFeedbackMessage(`Dish "${fields.name}" updated successfully.`);
      } else {
        const created = await createFood({
          name: fields.name,
          description: fields.description,
          price: fields.price,
          categoryId,
        });
        targetId = created.id;
        setFeedbackMessage(`Dish "${fields.name}" created successfully.`);
      }

      if (image && targetId) {
        try {
          await uploadFoodImage(targetId, image);
        } catch (err) {
          console.error("Image upload failed:", err);
          setErrorMessage(
            err instanceof Error ? err.message : "Dish saved, but image upload failed"
          );
        }
      }

      await loadData();
    } catch (err) {
      console.error("Failed to save food item:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to save food item"
      );
    }
  }

  async function saveBranchOverride(data: {
    price?: number;
    isManuallyAvailable?: boolean;
  }) {
    if (!overrideTarget || !branchViewId) return;
    await setBranchFoodOverride(overrideTarget.id, branchViewId, data);
    const branchName =
      branches.find((b) => b.id === branchViewId)?.name ?? "branch";
    setFeedbackMessage(
      `Branch override saved for "${overrideTarget.name}" (${branchName}).`
    );
    await loadData();
  }

  const q = search.trim().toLowerCase();
  const visible = items.filter(
    (f) =>
      (filter === "all" || f.category === filter) &&
      f.name.toLowerCase().includes(q)
  );

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      setErrorMessage("");
      await apiDeleteFood(toDelete.id);
      setItems((prev) => prev.filter((f) => f.id !== toDelete.id));
      setFeedbackMessage(`"${toDelete.name}" was deleted from the menu.`);
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Cannot delete dish because it is referenced in past orders."
      );
    }
    setToDelete(null);
  }

  const selectedBranchObj = branches.find((b) => b.id === branchViewId) ?? null;

  const columns: Column<FoodItem>[] = [
    {
      header: t("image"),
      className: "w-20",
      cell: (f) => (
        <div className="group relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-secondary">
          <img
            src={f.imageUrl || "/default-food.png"}
            alt={f.name}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/doro-wot-feast.jpg";
            }}
          />
          <label
            className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-0.5 bg-black/60 text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100"
            title={`${t("uploadImage")}: ${f.name}`}
          >
            <Camera className="size-4" />
            <span className="flex items-center gap-0.5 leading-tight">
              <Plus className="size-2.5" /> Image
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleDirectUpload(f.id, file);
              }}
            />
          </label>
        </div>
      ),
    },
    {
      header: t("foodName"),
      cell: (f) => (
        <div>
          <span className="block font-bold text-foreground">{f.name}</span>
          {f.description && (
            <span className="line-clamp-1 max-w-xs text-xs text-muted">
              {f.description}
            </span>
          )}
        </div>
      ),
    },
    { header: t("foodCategory"), cell: (f) => categoryLabel(f.category) },
    {
      header: branchViewId ? "Effective Price" : t("foodPrice"),
      cell: (f) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-semibold">
            {formatCurrency(f.price)}
          </span>
          {branchViewId &&
            f.globalPrice !== undefined &&
            f.price !== f.globalPrice && (
              <span className="text-[11px] text-muted">
                (Base {formatCurrency(f.globalPrice)})
              </span>
            )}
        </div>
      ),
    },
    {
      header: t("foodStatus"),
      cell: (f) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {f.available ? (
            <Badge variant="active">{t("active")}</Badge>
          ) : (
            <Badge variant="disabled">{t("unavailable")}</Badge>
          )}
          {f.isStockOut && <Badge variant="low">Stock Out</Badge>}
        </div>
      ),
    },
    {
      header: t("actions"),
      className: "text-right",
      cell: (f) => (
        <div className="flex flex-wrap justify-end gap-2 text-muted">
          {branchViewId && (
            <button
              type="button"
              onClick={() => setOverrideTarget(f)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-surface-secondary"
            >
              <SlidersHorizontal className="size-3" />
              <span>Override</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing(f)}
            aria-label={`Edit ${f.name}`}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-surface-secondary"
          >
            <Pencil className="size-3" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => setToDelete(f)}
            aria-label={`Delete ${f.name}`}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-danger transition-colors hover:bg-surface-secondary"
          >
            <Trash2 className="size-3" />
            <span>Delete</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={title ?? t("menuManagement")}
        description={
          description ??
          "Create dishes, edit details, and organize menu categories"
        }
        search={{ value: search, onChange: setSearch }}
      />

      {feedbackMessage && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-success">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            {feedbackMessage}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackMessage("")}
            className="hover:opacity-75"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            {errorMessage}
          </span>
          <button
            type="button"
            onClick={() => setErrorMessage("")}
            className="hover:opacity-75"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="overflow-x-auto pb-1">
          <FilterTabs
            value={filter}
            onChange={setFilter}
            tabs={[{ value: "all", label: t("all") }, ...categories]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 0 && (
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground">
              <Building2 className="size-3.5 text-primary" />
              <select
                aria-label="Preview Branch Catalog"
                value={branchViewId}
                onChange={(e) => setBranchViewId(e.target.value)}
                className="bg-transparent text-xs font-semibold outline-none"
              >
                <option value="">Global Base Catalog</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button
            onClick={() => setEditing("new")}
            className="inline-flex items-center gap-1.5"
          >
            <Plus className="size-4" />
            <span>{t("addFoodItem")}</span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => setManagingCategories(true)}
            className="inline-flex items-center gap-1.5"
          >
            <FolderCog className="size-4" />
            <span>Manage Categories</span>
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden rounded-2xl shadow-xs">
        <DataTable
          columns={columns}
          data={visible}
          getRowKey={(f) => f.id}
          emptyMessage={t("noDishesFound")}
        />
      </Card>

      {editing && (
        <FoodFormModal
          key={editing === "new" ? "new" : editing.id}
          food={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSave={saveFood}
        />
      )}

      {overrideTarget && selectedBranchObj && (
        <BranchOverrideModal
          food={overrideTarget}
          branchName={selectedBranchObj.name}
          onClose={() => setOverrideTarget(null)}
          onSave={saveBranchOverride}
        />
      )}

      {managingCategories && (
        <ManageCategoriesModal
          categories={apiCategories}
          onClose={() => setManagingCategories(false)}
          onRefresh={loadData}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          title="Delete food item"
          message={`Are you sure you want to delete "${toDelete.name}" from the menu? If this dish is in past orders, it cannot be deleted.`}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  );
}
