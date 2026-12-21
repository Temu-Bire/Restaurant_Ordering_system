import { useState, useEffect } from "react";
import { Plus, CheckCircle2 } from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import Input from "../../../shared/components/ui/Input";
import Modal from "../../../shared/components/ui/Modal";
import Select from "../../../shared/components/ui/Select";
import TableTile from "../components/TableTile";
import type { RestaurantTable, TableStatus } from "../types";
import {
  listTables,
  createTable,
  updateTable as apiUpdateTable,
  updateTableStatus as apiUpdateTableStatus,
  deleteTable as apiDeleteTable,
} from "../api/tablesApi";
import { listOrders, assignTable } from "../../orders/api/ordersApi";
import { formatTableName } from "../../../shared/utils/formatTableName";
import type { Order } from "../../orders/types";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { useAuth } from "../../auth/hooks/useAuth";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";

type Filter = "all" | TableStatus;

/* ---------- Add / Edit modal ---------- */
interface TableFormProps {
  table: RestaurantTable | null;
  onClose: () => void;
  onSave: (name: string, seats: number, section?: string) => void;
}

function TableFormModal({ table, onClose, onSave }: TableFormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(table?.name ?? "");
  const [seats, setSeats] = useState(String(table?.seats ?? 4));
  const [section, setSection] = useState(table?.section ?? "Main Dining");
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const seatCount = Number(seats);
    if (!name.trim()) return setError("Table name is required");
    if (!Number.isInteger(seatCount) || seatCount < 1)
      return setError("Seats must be a whole number of at least 1");
    onSave(name.trim(), seatCount, section.trim() || undefined);
    onClose();
  }

  return (
    <Modal open onClose={onClose} title={table ? "Edit Table" : "Add Table"}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input
          id="tname"
          label="Table Name *"
          placeholder="e.g. Table 9"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          id="tseats"
          label="Seating Capacity *"
          type="number"
          min={1}
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
          error={error}
        />
        <Input
          id="tsection"
          label="Section (Optional)"
          placeholder="e.g. Main Dining"
          value={section}
          onChange={(e) => setSection(e.target.value)}
        />
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit">{t("save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function TablesPage({
  role: propRole,
  embedded = false,
}: {
  role?: string;
  embedded?: boolean;
} = {}) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const role = propRole ?? user?.role ?? "staff";

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<RestaurantTable | "new" | null>(null);
  const [toDelete, setToDelete] = useState<RestaurantTable | null>(null);

  const [orderId, setOrderId] = useState("");
  const [tableId, setTableId] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    listTables().then(setTables).catch(console.error);
    if (role === "staff") {
      listOrders()
        .then((all) =>
          setOrders(
            all.filter(
              (o) =>
                o.type === "dine-in" &&
                o.status !== "completed" &&
                o.status !== "cancelled",
            ),
          ),
        )
        .catch(console.error);
    }
  }, [role]);

  const visible = tables.filter((t) => {
    if (filter === "all") return true;
    if (filter === "available" || filter === "free") {
      return t.status === "available" || t.status === "free";
    }
    return t.status === filter;
  });

  async function saveTable(name: string, seats: number, section?: string) {
    try {
      if (editing && editing !== "new") {
        const updated = await apiUpdateTable(editing.id, { name, seats, section });
        setTables((prev) => prev.map((t) => (t.id === editing.id ? updated : t)));
      } else {
        const created = await createTable({ name, seats, section });
        setTables((prev) => [...prev, created]);
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function handleStatusChange(tableId: string, newStatus: TableStatus) {
    try {
      const updated = await apiUpdateTableStatus(tableId, newStatus);
      setTables((prev) => prev.map((t) => (t.id === tableId ? updated : t)));
      setNotice(`Table status updated to ${newStatus}`);
      setTimeout(() => setNotice(""), 3000);
    } catch (err) {
      console.error("Failed to change table status", err);
    }
  }

  function deleteTable(table: RestaurantTable) {
    setToDelete(table);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await apiDeleteTable(toDelete.id);
      setTables((prev) => prev.filter((t) => t.id !== toDelete.id));
    } catch (err) {
      console.error(err);
    }
    setToDelete(null);
  }

  const orderOptions = [
    { value: "", label: "Select order..." },
    ...orders.map((o) => ({
      value: o.id,
      label: `#${o.id} · ${o.type} (${o.lines.reduce((s, l) => s + l.quantity, 0)} items)`,
    })),
  ];

  const tableOptions = [
    { value: "", label: "Select table..." },
    ...tables.map((t) => ({
      value: t.id,
      label: `${t.name} (${t.status.toUpperCase()})`,
    })),
  ];

  async function assign() {
    if (!orderId || !tableId) return;
    try {
      await assignTable(orderId, tableId);
      const chosen = tables.find((t) => t.id === tableId);
      setNotice(`Order #${orderId} assigned to ${chosen ? formatTableName(chosen.name) : "table"}`);
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? { ...t, status: "occupied" as TableStatus } : t))
      );
    } catch (err) {
      console.error(err);
    }
    setOrderId("");
    setTableId("");
  }

  return (
    <>
      {!embedded && (
        <PageHeader
          title={t("navTables")}
          description={
            role === "admin"
              ? "Create and manage restaurant tables, sections, and seating capacities"
              : "Live floor management: monitor occupancy, clearing, and table turnaround"
          }
        />
      )}

      {notice && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs font-semibold text-success">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="overflow-x-auto pb-1">
          <FilterTabs
            value={filter}
            onChange={setFilter}
            tabs={[
              { value: "all", label: "All Tables" },
              { value: "available", label: "Available" },
              { value: "occupied", label: "Occupied" },
              { value: "cleaning", label: "Cleaning" },
              { value: "reserved", label: "Reserved" },
            ]}
          />
        </div>

        {role === "admin" && (
          <Button onClick={() => setEditing("new")} className="inline-flex items-center gap-1.5">
            <Plus className="size-4" />
            <span>Add Table</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {visible.map((table) => (
          <TableTile
            key={table.id}
            table={table}
            detailed
            onEdit={role === "admin" ? () => setEditing(table) : undefined}
            onDelete={role === "admin" ? () => deleteTable(table) : undefined}
            onChangeStatus={
              role === "staff" ? (st) => handleStatusChange(table.id, st) : undefined
            }
          />
        ))}
      </div>

      {role === "staff" && (
        <Card title="Assign Order to Table" className="mt-6 rounded-2xl shadow-xs">
          <div className="flex flex-col sm:flex-row flex-wrap items-end gap-3">
            <div className="w-full sm:min-w-48 sm:flex-1">
              <Select id="order" value={orderId} options={orderOptions} onChange={(e) => setOrderId(e.target.value)} />
            </div>
            <div className="w-full sm:min-w-48 sm:flex-1">
              <Select id="table" value={tableId} options={tableOptions} onChange={(e) => setTableId(e.target.value)} />
            </div>
            <Button disabled={!orderId || !tableId} onClick={assign} className="w-full sm:w-auto">
              Assign
            </Button>
          </div>
        </Card>
      )}

      {editing && (
        <TableFormModal
          key={editing === "new" ? "new" : editing.id}
          table={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={saveTable}
        />
      )}
      {toDelete && (
        <ConfirmDialog
          title="Delete table"
          message={`Delete table ${toDelete.name}?`}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  );
}
