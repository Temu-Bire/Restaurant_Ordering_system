import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Users, Clock, Trash2, CheckCircle2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import EmptyState from "../../../shared/components/ui/EmptyState";
import Input from "../../../shared/components/ui/Input";
import Select from "../../../shared/components/ui/Select";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";
import Modal from "../../../shared/components/ui/Modal";
import StatCard from "../../../shared/components/ui/StatCard";
import {
  listReservations,
  createReservation,
  updateReservation,
  cancelReservation,
  type Reservation,
  type CreateReservationInput,
} from "../api/reservationsApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { useAuth } from "../../auth/hooks/useAuth";
import { PATHS } from "../../../app/paths";
import { listTables } from "../../tables/api/tablesApi";
import type { RestaurantTable } from "../../tables/types";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  seated: "Seated",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_VARIANT: Record<string, "pending" | "confirmed" | "ready" | "served" | "completed" | "cancelled" | "active" | "inactive"> = {
  pending: "pending",
  confirmed: "confirmed",
  seated: "ready",
  completed: "completed",
  cancelled: "cancelled",
};

export default function ReservationsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isWaiter = user?.role === "WAITER";
  const isStaff = isWaiter || user?.role === "ADMIN";
  const [list, setList] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  // Form state
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [partySize, setPartySize] = useState("1");
  const [reservationDate, setReservationDate] = useState("");
  const [reservationTime, setReservationTime] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [tableId, setTableId] = useState("");

  async function fetchReservations() {
    try {
      const reservations = await listReservations();
      setList(reservations);
    } catch (err) {
      setErrorMessage("Failed to load reservations");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchReservations();
    listTables()
      .then((loaded) => {
        setTables(loaded);
        if (loaded.length > 0) setTableId((prev) => prev || loaded[0].id);
      })
      .catch(console.error);
  }, []);

  function resetForm() {
    setCustomerName("");
    setCustomerPhone("");
    setPartySize("1");
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setReservationDate(tomorrow.toISOString().split("T")[0]);
    setReservationTime("12:00");
    setSpecialRequests("");
  }

  useEffect(() => {
    resetForm();
  }, []);

  async function handleSave() {
    try {
      const data: CreateReservationInput = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        tableId: tableId || tables[0]?.id || "",
        partySize: parseInt(partySize, 10),
        reservationAt: new Date(`${reservationDate}T${reservationTime || "12:00"}`).toISOString(),
        specialRequests: specialRequests.trim() || undefined,
      };
      if (editing) {
        await updateReservation(editing.id, {
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          tableId: data.tableId,
          partySize: data.partySize,
          reservationAt: data.reservationAt,
          specialRequests: data.specialRequests,
        });
      } else {
        await createReservation(data);
      }
      setOpenModal(false);
      setEditing(null);
      void fetchReservations();
    } catch (err) {
      setErrorMessage("Failed to save reservation");
      console.error(err);
    }
  }

  async function handleSeat(id: string) {
    try {
      await updateReservation(id, { status: "seated" });
      void fetchReservations();
    } catch (err) {
      setErrorMessage("Failed to seat this reservation");
      console.error(err);
    }
  }

  async function handleCancel(id: string) {
    try {
      await cancelReservation(id);
      setList((prev) => prev.map((r) => (r.id === id ? { ...r, status: "cancelled" } : r)));
      setConfirmCancelId(null);
    } catch (err) {
      setErrorMessage("Failed to cancel reservation");
      console.error(err);
    }
  }

  const columns: Column<Reservation>[] = [
    {
      header: t("customer"),
      cell: (r) => (
        <div className="flex items-center gap-2">
          <Users className="size-3.5 shrink-0 text-muted" />
          <span className="font-semibold text-foreground">{r.customerName}</span>
        </div>
      ),
    },
    {
      header: t("phone"),
      cell: (r) => (
        <span className="text-[12px] text-foreground font-mono">{r.customerPhone}</span>
      ),
    },
    {
      header: t("partySize"),
      cell: (r) => (
        <span className="text-[12px] text-foreground">{r.partySize} {t("guests")}</span>
      ),
    },
    {
      header: t("dateTime"),
      cell: (r) => (
        <div className="text-[12px] text-foreground">
          <div className="font-mono">{r.reservationDate}</div>
          <div className="font-mono">{r.reservationTime}</div>
        </div>
      ),
    },
    {
      header: t("status"),
      cell: (r) => (
        <Badge
          variant={STATUS_VARIANT[r.status] ?? "neutral"}
          className="text-[11px] font-bold capitalize"
        >
          {STATUS_LABEL[r.status] ?? r.status}
        </Badge>
      ),
    },
    {
      header: t("actions"),
      className: "text-right",
      cell: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {isStaff && (r.status === "pending" || r.status === "confirmed") && (
            <Button size="sm" variant="outline" onClick={() => void handleSeat(r.id)}>
              Seat
            </Button>
          )}
          {isWaiter && (r.status === "seated" || r.status === "confirmed" || r.status === "pending") && (
            <Button
              size="sm"
              onClick={() =>
                navigate(`${PATHS.waiter.newOrder}?reservationId=${encodeURIComponent(r.id)}`)
              }
            >
              Start order
            </Button>
          )}
          {r.status !== "cancelled" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmCancelId(r.id)}
            >
              {t("cancel")}
            </Button>
          )}
        </div>
      ),
    },
  ];

  if (loading) {
    return <div className="py-10 text-center text-muted">{t("loading")}</div>;
  }

  return (
    <>
      <PageHeader
        title={t("reservationsTitle")}
        description={t("reservationsDesc")}
        action={
          <Button onClick={() => setOpenModal(true)}>{t("addReservation")}</Button>
        }
      />

      {errorMessage && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-danger">
          <span className="flex items-center gap-2">
            <Calendar className="size-4 shrink-0" />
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

      <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label={t("totalReservations")}
          value={list.length}
          icon={<Calendar className="size-6" />}
          tone="primary"
        />
        <StatCard
          label={t("pendingReservations")}
          value={list.filter((r) => r.status === "pending").length}
          icon={<Clock className="size-6" />}
          tone="info"
        />
        <StatCard
          label={t("confirmedReservations")}
          value={list.filter((r) => r.status === "confirmed").length}
          icon={<CheckCircle2 className="size-6" />}
          tone="success"
        />
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<Calendar className="size-6" />}
          title={t("noReservations")}
          message={t("noReservationsFound")}
          action={
            <Button onClick={() => setOpenModal(true)}>
              {t("addReservation")}
            </Button>
          }
        />
      ) : (
        <Card className="rounded-2xl shadow-xs overflow-hidden">
          <DataTable
            columns={columns}
            data={list}
            getRowKey={(r) => r.id}
            emptyMessage={t("empty")}
          />
        </Card>
      )}

      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        title={editing ? t("editReservation") : t("addReservation")}
      >
        <form onSubmit={(e) => { e.preventDefault(); void handleSave(); }} className="space-y-4 max-h-[80vh] overflow-y-auto px-1">
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="customerName"
              label={t("customerName")}
              placeholder={t("customerNamePlaceholder")}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            <Input
              id="customerPhone"
              label={t("customerPhone")}
              placeholder={t("customerPhonePlaceholder")}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="partySize"
              label={t("partySize")}
              type="number"
              min="1"
              value={partySize}
              onChange={(e) => setPartySize(e.target.value)}
            />
            <Input
              id="reservationDate"
              label={t("reservationDate")}
              type="date"
              value={reservationDate}
              onChange={(e) => setReservationDate(e.target.value)}
            />
          </div>
          <Select
            id="tableId"
            label="Table"
            options={tables.map((tb) => ({
              value: tb.id,
              label: `${tb.name} (${tb.seats} seats)`,
            }))}
            value={tableId}
            onChange={(e) => setTableId(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="reservationTime"
              label={t("reservationTime")}
              type="time"
              value={reservationTime}
              onChange={(e) => setReservationTime(e.target.value)}
            />
            <Select
              id="status"
              label={t("status")}
              options={[
                { value: "pending", label: STATUS_LABEL.pending },
                { value: "confirmed", label: STATUS_LABEL.confirmed },
                { value: "seated", label: STATUS_LABEL.seated },
                { value: "completed", label: STATUS_LABEL.completed },
                { value: "cancelled", label: STATUS_LABEL.cancelled },
              ]}
              value={editing?.status ?? "pending"}
              onChange={() => {
                // Handled via update
              }}
            />
          </div>
          <Input
            id="specialRequests"
            label={t("specialRequests")}
            placeholder={t("specialRequestsPlaceholder")}
            value={specialRequests}
            onChange={(e) => setSpecialRequests(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button variant="secondary" type="button" onClick={() => setOpenModal(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit">{t("save")}</Button>
          </div>
        </form>
      </Modal>

      {confirmCancelId && (
        <ConfirmDialog
          title={t("cancelReservation")}
          message={t("cancelReservationConfirm")}
          onConfirm={() => {
            const id = confirmCancelId;
            setConfirmCancelId(null);
            void handleCancel(id);
          }}
          onCancel={() => setConfirmCancelId(null)}
        />
      )}
    </>
  );
}
