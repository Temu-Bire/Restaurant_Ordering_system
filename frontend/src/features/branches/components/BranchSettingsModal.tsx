import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import Button from "../../../shared/components/ui/Button";
import Checkbox from "../../../shared/components/ui/Checkbox";
import Input from "../../../shared/components/ui/Input";
import Modal from "../../../shared/components/ui/Modal";
import {
  getBranchSettings,
  updateBranchSettings,
} from "../../settings/api/settingsApi";
import type { Branch } from "../types";

interface BranchSettingsModalProps {
  branch: Branch;
  onClose: () => void;
}

export default function BranchSettingsModal({
  branch,
  onClose,
}: BranchSettingsModalProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [taxRate, setTaxRate] = useState("15");
  const [deliveryFee, setDeliveryFee] = useState("50");
  const [cashEnabled, setCashEnabled] = useState(false);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [mobileEnabled, setMobileEnabled] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getBranchSettings(branch.id)
      .then((s) => {
        if (!active) return;
        setTaxRate(String(s.taxRate));
        setDeliveryFee(String(s.deliveryFee));
        setCashEnabled(s.cashEnabled);
        setCardEnabled(s.cardEnabled);
        setMobileEnabled(s.mobileEnabled);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load branch settings"
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [branch.id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);

    const parsedTax = Number(taxRate);
    const parsedFee = Number(deliveryFee);

    if (Number.isNaN(parsedTax) || parsedTax < 0 || parsedTax > 100) {
      setError("Tax rate must be between 0 and 100");
      return;
    }
    if (Number.isNaN(parsedFee) || parsedFee < 0 || parsedFee > 10000) {
      setError("Delivery fee must be between 0 and 10,000");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateBranchSettings(branch.id, {
        taxRate: parsedTax,
        deliveryFee: parsedFee,
        cashEnabled,
        cardEnabled,
        mobileEnabled,
      });
      setTaxRate(String(updated.taxRate));
      setDeliveryFee(String(updated.deliveryFee));
      setCashEnabled(updated.cashEnabled);
      setCardEnabled(updated.cardEnabled);
      setMobileEnabled(updated.mobileEnabled);
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save branch settings"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Branch Settings: ${branch.name}`}>
      {loading ? (
        <p className="py-8 text-center text-sm text-muted">
          Loading branch settings...
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs font-semibold text-danger">
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {saved && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs font-semibold text-success">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Branch settings updated.</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="branch-tax-rate"
              label="Tax Rate (%)"
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={taxRate}
              onChange={(e) => {
                setTaxRate(e.target.value);
                setSaved(false);
              }}
            />
            <Input
              id="branch-delivery-fee"
              label="Delivery Fee (ETB)"
              type="number"
              step="0.01"
              min="0"
              max="10000"
              value={deliveryFee}
              onChange={(e) => {
                setDeliveryFee(e.target.value);
                setSaved(false);
              }}
            />
          </div>

          <fieldset className="space-y-2 rounded-xl border border-border bg-surface-secondary/40 p-3.5">
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-muted">
              Accepted Payment Channels
            </legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
              <Checkbox
                label="Mobile (Chapa / Telebirr)"
                checked={mobileEnabled}
                onChange={(e) => {
                  setMobileEnabled(e.target.checked);
                  setSaved(false);
                }}
              />
              <Checkbox
                label="Cash"
                checked={cashEnabled}
                onChange={(e) => {
                  setCashEnabled(e.target.checked);
                  setSaved(false);
                }}
              />
              <Checkbox
                label="Card"
                checked={cardEnabled}
                onChange={(e) => {
                  setCardEnabled(e.target.checked);
                  setSaved(false);
                }}
              />
            </div>
          </fieldset>

          <div className="flex justify-end gap-3 border-t border-border pt-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Branch Settings"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
