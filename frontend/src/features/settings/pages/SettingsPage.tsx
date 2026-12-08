import { useState, useEffect, type FormEvent } from "react";
import { AlertCircle, Building2, CheckCircle2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import Checkbox from "../../../shared/components/ui/Checkbox";
import Input from "../../../shared/components/ui/Input";
import Select from "../../../shared/components/ui/Select";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { useBranch } from "../../branches/hooks/useBranch";
import {
  orderTypeOptions,
  type OrderType,
} from "../../orders/types";
import {
  getBranchSettings,
  getSettings,
  updateBranchSettings,
  updateSettings,
  type Settings,
  type UpdateSettingsInput,
} from "../api/settingsApi";
import DeliveryManagementCard from "../../delivery/components/DeliveryManagementCard";

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
}

/* ---------- Restaurant info ---------- */
function RestaurantInfoForm({
  initial,
  onSave,
}: {
  initial: Settings;
  onSave: (p: UpdateSettingsInput) => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: initial.name,
    phone: initial.phone,
    address: initial.address,
    currency: initial.currency,
    taxRate: String(initial.taxRate),
  });
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    taxRate?: string;
  }>({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const set =
    (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setSaved(false);
      setSubmitError("");
    };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitError("");

    const tax = Number(form.taxRate);
    const next: typeof errors = {};
    if (!form.name.trim()) next.name = "Restaurant name is required";
    if (!form.phone.trim()) next.phone = "Phone is required";
    if (form.taxRate.trim() === "" || Number.isNaN(tax) || tax < 0 || tax > 100)
      next.taxRate = "Enter a tax rate between 0 and 100";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        currency: form.currency,
        taxRate: tax,
      });
      setSaved(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to save restaurant info"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Restaurant Info">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {submitError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs font-semibold text-danger">
            <AlertCircle className="size-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <Input
          id="rest-name"
          label="Restaurant Name"
          value={form.name}
          onChange={set("name")}
          error={errors.name}
        />
        <Input
          id="rest-phone"
          label="Phone"
          type="tel"
          value={form.phone}
          onChange={set("phone")}
          error={errors.phone}
        />
        <Input
          id="rest-address"
          label="Address"
          value={form.address}
          onChange={set("address")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            id="rest-currency"
            label="Currency"
            value={form.currency}
            options={[
              { value: "USD", label: "USD ($)" },
              { value: "ETB", label: "ETB (Br)" },
            ]}
            onChange={set("currency")}
          />
          <Input
            id="rest-tax"
            label="Tax Rate (%)"
            type="number"
            step="0.1"
            min="0"
            max="100"
            value={form.taxRate}
            onChange={set("taxRate")}
            error={errors.taxRate}
          />
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-success">
              <CheckCircle2 className="size-4" />
              <span>Settings saved.</span>
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

/* ---------- Operations ---------- */
function OperationsForm({
  initial,
  onSave,
}: {
  initial: Settings;
  onSave: (p: UpdateSettingsInput) => Promise<void>;
}) {
  const [orderTypes, setOrderTypes] = useState<OrderType[]>(initial.orderTypes);
  const [fee, setFee] = useState(String(initial.deliveryFee));
  const [errors, setErrors] = useState<{
    orderTypes?: string;
    fee?: string;
  }>({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitError("");

    const feeValue = Number(fee);
    const next: typeof errors = {};

    if (orderTypes.length === 0)
      next.orderTypes = "Enable at least one order type";
    if (fee.trim() === "" || Number.isNaN(feeValue) || feeValue < 0)
      next.fee = "Enter a fee of 0 or more";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      await onSave({ orderTypes, deliveryFee: feeValue });
      setSaved(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to save operations settings"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Operations & Fulfillment">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {submitError && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs font-semibold text-danger">
            <AlertCircle className="size-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <fieldset>
          <legend className="mb-2 text-[13px] font-semibold">
            Order Types Enabled
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {orderTypeOptions.map((o) => (
              <Checkbox
                key={o.value}
                label={o.label}
                checked={orderTypes.includes(o.value)}
                onChange={() => {
                  setOrderTypes((prev) => toggle(prev, o.value));
                  setSaved(false);
                }}
              />
            ))}
          </div>
          {errors.orderTypes && (
            <p className="mt-1.5 text-xs text-danger">{errors.orderTypes}</p>
          )}
        </fieldset>

        <Input
          id="ops-fee"
          label="Default Base Delivery Fee (ETB)"
          type="number"
          step="0.01"
          min="0"
          value={fee}
          onChange={(e) => {
            setFee(e.target.value);
            setSaved(false);
          }}
          error={errors.fee}
        />

        <div className="rounded-xl border border-border bg-surface-secondary/40 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-muted">
              Global Payment Methods:
            </span>
            <span className="font-bold text-foreground">
              {initial.paymentMethods.join(", ") || "MOBILE"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-muted">
              Default Low-stock Minimum:
            </span>
            <span className="font-bold text-foreground">
              {initial.lowStockMinimum} kg
            </span>
          </div>
          <p className="pt-1 text-[11px] text-muted">
            Per-branch payment channels (Cash, Card, Mobile) can be configured in
            Branch Settings below.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-success">
              <CheckCircle2 className="size-4" />
              <span>Settings saved.</span>
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

/* ---------- Per-Branch Settings Card ---------- */
function BranchSettingsCard() {
  const { branches, selectedBranchId, setSelectedBranchId } = useBranch();
  const [branchId, setBranchId] = useState<string>(selectedBranchId ?? "");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [taxRate, setTaxRate] = useState("15");
  const [deliveryFee, setDeliveryFee] = useState("50");
  const [cashEnabled, setCashEnabled] = useState(false);
  const [cardEnabled, setCardEnabled] = useState(false);
  const [mobileEnabled, setMobileEnabled] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!branchId && branches.length > 0) {
      setBranchId(selectedBranchId ?? branches[0].id);
    }
  }, [branchId, branches, selectedBranchId]);

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    setLoading(true);
    setError("");
    setSaved(false);
    getBranchSettings(branchId)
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
            : "Failed to load branch settings"
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  if (branches.length === 0) return null;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!branchId) return;
    setError("");
    setSaved(false);

    const parsedTax = Number(taxRate);
    const parsedFee = Number(deliveryFee);
    if (Number.isNaN(parsedTax) || parsedTax < 0 || parsedTax > 100) {
      setError("Branch tax rate must be between 0 and 100");
      return;
    }
    if (Number.isNaN(parsedFee) || parsedFee < 0 || parsedFee > 10000) {
      setError("Branch delivery fee must be between 0 and 10,000");
      return;
    }

    setSaving(true);
    try {
      await updateBranchSettings(branchId, {
        taxRate: parsedTax,
        deliveryFee: parsedFee,
        cashEnabled,
        cardEnabled,
        mobileEnabled,
      });
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update branch settings"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Branch-Specific Settings"
      description="Configure tax rate, delivery fee, and payment methods per branch"
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Building2 className="size-4 text-primary" />
        <select
          aria-label="Select Branch for Settings"
          value={branchId}
          onChange={(e) => {
            setBranchId(e.target.value);
            setSelectedBranchId(e.target.value || null);
          }}
          className="rounded-xl border border-border bg-surface-secondary px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-primary"
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="py-4 text-xs text-muted">Loading branch settings...</p>
      ) : (
        <form onSubmit={handleSave} className="space-y-4" noValidate>
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs font-semibold text-danger">
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="branch-cfg-tax"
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
              id="branch-cfg-fee"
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

          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold">
              Branch Payment Channels
            </legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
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
  );
}

/* ---------- Page ---------- */
export default function SettingsPage() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    getSettings()
      .then(setSettings)
      .catch((err) => {
        console.error(err);
        setLoadError(
          err instanceof Error ? err.message : "Failed to load settings"
        );
      });
  }, []);

  if (loadError) {
    return (
      <>
        <PageHeader
          title={t("navSettings")}
          description="Restaurant system configuration & branch defaults"
        />
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm font-semibold text-danger">
          <AlertCircle className="size-5 shrink-0" />
          <span>{loadError}</span>
        </div>
      </>
    );
  }

  if (!settings) {
    return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  }

  async function save(partial: UpdateSettingsInput) {
    const updated = await updateSettings(partial);
    setSettings(updated);
  }

  return (
    <>
      <PageHeader
        title={t("navSettings")}
        description="Restaurant system configuration & branch defaults"
      />
      <div className="space-y-6">
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <RestaurantInfoForm initial={settings} onSave={save} />
          <OperationsForm initial={settings} onSave={save} />
        </div>

        <BranchSettingsCard />

        <DeliveryManagementCard />
      </div>
    </>
  );
}
