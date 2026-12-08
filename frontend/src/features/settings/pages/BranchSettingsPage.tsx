import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Building2, CheckCircle2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import Checkbox from "../../../shared/components/ui/Checkbox";
import Input from "../../../shared/components/ui/Input";
import { useBranch } from "../../branches/hooks/useBranch";
import {
  getBranchSettings,
  getSettings,
  updateBranchSettings,
  type Settings,
} from "../api/settingsApi";

export default function BranchSettingsPage() {
  const { branches, selectedBranch, selectedBranchId, setSelectedBranchId } =
    useBranch();
  const [globalSettings, setGlobalSettings] = useState<Settings | null>(null);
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
    getSettings().then(setGlobalSettings).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedBranchId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    setSaved(false);
    getBranchSettings(selectedBranchId)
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
  }, [selectedBranchId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedBranchId) {
      setError("No branch assigned");
      return;
    }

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
      const updated = await updateBranchSettings(selectedBranchId, {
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
    <>
      <PageHeader
        title="Branch Settings"
        description="Configure tax rate, delivery fee, and accepted payment channels for your branch"
      />

      {branches.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs">
            <Building2 className="size-4 text-primary" />
            <span className="font-semibold text-muted">Branch:</span>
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

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Branch Operations & Payments">
          {!selectedBranchId ? (
            <p className="text-sm text-muted">
              No branch is assigned to this account yet.
            </p>
          ) : loading ? (
            <p className="py-6 text-sm text-muted">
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

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="bm-tax-rate"
                  label="Branch Tax Rate (%)"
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
                  id="bm-delivery-fee"
                  label="Branch Delivery Fee (ETB)"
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
                  Payment Methods
                </legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
                  <Checkbox
                    label="Mobile"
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

              <div className="flex items-center gap-3">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Branch Settings"}
                </Button>
                {saved && (
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-success">
                    <CheckCircle2 className="size-4" />
                    <span>Branch settings saved.</span>
                  </span>
                )}
              </div>
            </form>
          )}
        </Card>

        {globalSettings && (
          <Card
            title="Global Restaurant Defaults"
            description="Read-only network defaults managed by HQ"
          >
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">Brand Name</dt>
                <dd className="font-bold text-foreground">
                  {globalSettings.name}
                </dd>
              </div>
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">Currency</dt>
                <dd className="font-bold text-foreground">
                  {globalSettings.currency}
                </dd>
              </div>
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">Default Tax Rate</dt>
                <dd className="font-bold text-foreground">
                  {globalSettings.taxRate}%
                </dd>
              </div>
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">Default Delivery Fee</dt>
                <dd className="font-bold text-foreground">
                  {globalSettings.deliveryFee} {globalSettings.currency}
                </dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-muted">Enabled Order Types</dt>
                <dd className="font-bold text-foreground">
                  {globalSettings.orderTypes.join(", ")}
                </dd>
              </div>
            </dl>
          </Card>
        )}
      </div>
    </>
  );
}
