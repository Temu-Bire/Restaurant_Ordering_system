import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";

import Button from "../../../shared/components/ui/Button";
import Checkbox from "../../../shared/components/ui/Checkbox";
import Input from "../../../shared/components/ui/Input";
import Modal from "../../../shared/components/ui/Modal";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import type { FoodItem } from "../types";

interface BranchOverrideModalProps {
  food: FoodItem;
  branchName: string;
  onClose: () => void;
  onSave: (data: {
    price?: number;
    isManuallyAvailable?: boolean;
  }) => Promise<void>;
}

export default function BranchOverrideModal({
  food,
  branchName,
  onClose,
  onSave,
}: BranchOverrideModalProps) {
  const [price, setPrice] = useState(String(food.price));
  const [isManuallyAvailable, setIsManuallyAvailable] = useState(
    food.isManuallyAvailable ?? food.available
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    const parsedPrice = Number(price);
    if (
      price.trim() === "" ||
      Number.isNaN(parsedPrice) ||
      parsedPrice < 0.01 ||
      parsedPrice > 100000
    ) {
      setError("Enter a valid price between 0.01 and 100,000");
      return;
    }

    setSaving(true);
    try {
      await onSave({
        price: parsedPrice,
        isManuallyAvailable,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save branch override"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Branch Override: ${food.name}`}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs font-semibold text-danger">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-xl border border-border bg-surface-secondary/50 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted">Target Branch:</span>
            <span className="font-bold text-foreground">{branchName}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-muted">Global Base Price:</span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrency(food.globalPrice ?? food.price)}
            </span>
          </div>
        </div>

        <Input
          id="override-price"
          label="Branch Price (ETB)"
          type="number"
          step="0.01"
          min="0.01"
          max="100000"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />

        <div className="rounded-xl border border-border bg-surface-secondary/40 p-3">
          <Checkbox
            label="Manually available at this branch"
            checked={isManuallyAvailable}
            onChange={(e) => setIsManuallyAvailable(e.target.checked)}
          />
          {food.isStockOut && (
            <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
              Currently flagged out of stock by inventory. Restocking restores
              stock-out automatically.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-border pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Override"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
