import { useState, useEffect, useCallback } from "react";
import { MapPin, Home, Building, Trash2, CheckCircle2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import EmptyState from "../../../shared/components/ui/EmptyState";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";
import AddressFormModal from "../components/AddressFormModal";
import {
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
} from "../api/addressesApi";
import type { DeliveryAddress } from "../types";
import { useTranslation } from "../../../shared/hooks/useTranslation";

const LABEL_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  work: Building,
  other: MapPin,
};

export default function AddressesPage() {
  const { t } = useTranslation();
  const [list, setList] = useState<DeliveryAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<DeliveryAddress | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  async function fetchAddresses() {
    try {
      const addresses = await listAddresses();
      setList(addresses);
    } catch (err) {
      setErrorMessage("Failed to load addresses");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchAddresses();
  }, []);

  async function handleSetDefault(id: string) {
    try {
      const updated = await setDefaultAddress(id);
      setList((prev) =>
        prev.map((a) =>
          a.id === id
            ? updated
            : { ...a, isDefault: a.id === id ? true : a.isDefault }
        )
      );
      // Set all others to not default
      setList((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isDefault: true } : { ...a, isDefault: false }))
      );
    } catch (err) {
      setErrorMessage("Failed to set default address");
      console.error(err);
    }
  }

  async function handleSave(address: DeliveryAddress) {
    try {
      if (editing) {
        const updated = await updateAddress(editing.id, {
          label: address.label,
          recipientName: address.recipientName,
          phone: address.phone,
          city: address.city,
          area: address.area,
          street: address.street,
          landmark: address.landmark,
          building: address.building,
          apartment: address.apartment,
          deliveryInstructions: address.deliveryInstructions,
          isDefault: address.isDefault,
        });
        setList((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      } else {
        const created = await createAddress({
          label: address.label,
          recipientName: address.recipientName,
          phone: address.phone,
          city: address.city,
          area: address.area,
          street: address.street,
          landmark: address.landmark,
          building: address.building,
          apartment: address.apartment,
          deliveryInstructions: address.deliveryInstructions,
          latitude: address.latitude,
          longitude: address.longitude,
          isDefault: address.isDefault,
        });
        setList((prev) => [created, ...prev]);
      }
      setOpenModal(false);
      setEditing(null);
    } catch (err) {
      setErrorMessage("Failed to save address");
      console.error(err);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteAddress(id);
      setList((prev) => prev.filter((a) => a.id !== id));
      setConfirmDeleteId(null);
      setDeletingId(null);
    } catch (err) {
      setErrorMessage("Failed to delete address");
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  }

  const defaultAddress = list.find((a) => a.isDefault);

  if (loading) {
    return <div className="py-10 text-center text-muted">{t("loading")}</div>;
  }

  return (
    <>
      <PageHeader
        title={t("addressesTitle")}
        description={t("addressesDesc")}
        action={
          <Button onClick={() => setOpenModal(true)}>{t("addAddress")}</Button>
        }
      />

      {errorMessage && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0" />
            {errorMessage}
          </span>
          <button
            onClick={() => setErrorMessage("")}
            className="hover:opacity-75"
            aria-label="Dismiss error"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}

      {defaultAddress && (
        <Card className="rounded-2xl shadow-xs overflow-hidden mb-6">
          <div className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="flex size-10 items-center justify-center rounded-xl bg-success/15 text-success"
              >
                <CheckCircle2 className="size-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground">
                  {t("defaultAddress")}
                </p>
                <p className="text-[12px] text-muted">
                  {defaultAddress.recipientName} · {defaultAddress.phone}
                </p>
                <p className="mt-1 text-[12px] text-foreground">
                  {defaultAddress.street}, {defaultAddress.area}, {defaultAddress.city}
                </p>
              </div>
            </div>
            <Badge variant="active" className="text-[11px] font-bold">
              {t("statusDefault")}
            </Badge>
          </div>
        </Card>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={<MapPin className="size-6" />}
          title={t("noAddresses")}
          message={t("noAddressesFound")}
          action={
            <Button onClick={() => setOpenModal(true)}>
              {t("addAddress")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {list.map((address) => {
            const Icon = LABEL_ICON[address.label] ?? MapPin;
            const bgClass =
              address.label === "home"
                ? "bg-success/15 text-success"
                : address.label === "work"
                  ? "bg-info/15 text-info"
                  : "bg-muted/15 text-muted";
            return (
              <Card
                key={address.id}
                className="rounded-2xl shadow-xs overflow-hidden cursor-pointer group"
                onClick={() => setEditing(address)}
              >
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${bgClass}`}>
                        <Icon className="size-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">
                          {address.label.charAt(0).toUpperCase() + address.label.slice(1)}
                        </p>
                        <p className="text-[12px] text-muted">
                          {address.recipientName} · {address.phone}
                        </p>
                      </div>
                    </div>
                    {address.isDefault && (
                      <Badge variant="success" className="text-[11px] font-bold">
                        {t("statusDefault")}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 text-[12px] text-foreground leading-relaxed">
                    {address.street}, {address.area}, {address.city}
                    {address.building ? `, ${address.building}` : ""}
                    {address.apartment ? `, ${address.apartment}` : ""}
                    {address.landmark ? ` · ${address.landmark}` : ""}
                  </p>
                  {!address.isDefault && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSetDefault(address.id);
                      }}
                      className="mt-3"
                    >
                      {t("setDefault")}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AddressFormModal
        open={openModal}
        onClose={() => setOpenModal(false)}
        onSaved={handleSave}
        addressToEdit={editing}
        saveFn={handleSave}
      />

      {confirmDeleteId && (
        <ConfirmDialog
          title={t("deleteAddress")}
          message={t("deleteAddressConfirm")}
          onConfirm={() => {
            const id = confirmDeleteId;
            setConfirmDeleteId(null);
            void handleDelete(id);
          }}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </>
  );
}
