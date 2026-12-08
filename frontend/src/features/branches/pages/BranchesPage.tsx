import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  Settings,
  X,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import ConfirmDialog from "../../../shared/components/ui/ConfirmDialog";
import DataTable, { type Column } from "../../../shared/components/ui/DataTable";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import StatCard from "../../../shared/components/ui/StatCard";
import { formatDate } from "../../../shared/utils/formatDate";
import {
  activateBranch,
  createBranch,
  deactivateBranch,
  listBranches,
  updateBranch,
} from "../api/branchesApi";
import BranchFormModal, { type BranchFormData } from "../components/BranchFormModal";
import BranchSettingsModal from "../components/BranchSettingsModal";
import { useBranch } from "../hooks/useBranch";
import type { Branch } from "../types";

type StatusFilter = "all" | "active" | "inactive";

export default function BranchesPage() {
  const { refreshBranches } = useBranch();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Branch | "new" | null>(null);
  const [settingsBranch, setSettingsBranch] = useState<Branch | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Branch | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadBranches = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await listBranches({ limit: 100 });
      setBranches(res.data ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load branches"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  async function handleSaveBranch(data: BranchFormData) {
    setError("");
    if (editing && editing !== "new") {
      await updateBranch(editing.id, data);
      setFeedback(`Branch "${data.name}" updated.`);
    } else {
      await createBranch({
        name: data.name,
        address: data.address,
        phone: data.phone,
      });
      setFeedback(`Branch "${data.name}" created.`);
    }
    await Promise.all([loadBranches(), refreshBranches()]);
  }

  async function confirmToggleStatus() {
    if (!toggleTarget) return;
    const target = toggleTarget;
    setToggleTarget(null);
    try {
      setError("");
      if (target.isActive) {
        await deactivateBranch(target.id);
        setFeedback(`Branch "${target.name}" deactivated.`);
      } else {
        await activateBranch(target.id);
        setFeedback(`Branch "${target.name}" activated.`);
      }
      await Promise.all([loadBranches(), refreshBranches()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update branch status"
      );
    }
  }

  const activeCount = branches.filter((b) => b.isActive).length;
  const inactiveCount = branches.length - activeCount;

  const q = search.trim().toLowerCase();
  const visible = branches.filter((b) => {
    const matchesStatus =
      filter === "all" ||
      (filter === "active" && b.isActive) ||
      (filter === "inactive" && !b.isActive);
    const matchesSearch =
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.address.toLowerCase().includes(q) ||
      b.phone.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const columns: Column<Branch>[] = [
    {
      header: "Branch",
      cell: (b) => (
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Building2 className="size-5" />
          </div>
          <div>
            <p className="font-bold text-foreground">{b.name}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
              <MapPin className="size-3 shrink-0" />
              <span>{b.address}</span>
            </p>
          </div>
        </div>
      ),
    },
    {
      header: "Phone",
      cell: (b) => (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Phone className="size-3.5 text-muted" />
          <span>{b.phone}</span>
        </span>
      ),
    },
    {
      header: "Status",
      cell: (b) =>
        b.isActive ? (
          <Badge variant="active">Active</Badge>
        ) : (
          <Badge variant="inactive">Inactive</Badge>
        ),
    },
    {
      header: "Created",
      cell: (b) => (
        <span className="text-xs text-muted">{formatDate(b.createdAt)}</span>
      ),
    },
    {
      header: "Actions",
      className: "text-right",
      cell: (b) => (
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setSettingsBranch(b)}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-surface-secondary transition-colors"
          >
            <Settings className="size-3.5" />
            <span>Settings</span>
          </button>
          <button
            type="button"
            onClick={() => setEditing(b)}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-primary hover:bg-surface-secondary transition-colors"
          >
            <Pencil className="size-3.5" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => setToggleTarget(b)}
            className={
              b.isActive
                ? "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-danger hover:bg-surface-secondary transition-colors"
                : "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-success hover:bg-surface-secondary transition-colors"
            }
          >
            <Power className="size-3.5" />
            <span>{b.isActive ? "Deactivate" : "Activate"}</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Branch Management"
        description="Create, configure, and manage restaurant branches across the network"
        search={{ value: search, onChange: setSearch }}
      />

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

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Branches"
          value={branches.length}
          icon={<Building2 className="size-6" />}
          tone="primary"
        />
        <StatCard
          label="Active Branches"
          value={activeCount}
          icon={<CheckCircle2 className="size-6" />}
          tone="success"
        />
        <StatCard
          label="Inactive Branches"
          value={inactiveCount}
          icon={<Power className="size-6" />}
          tone="danger"
        />
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs
          value={filter}
          onChange={(v) => setFilter(v as StatusFilter)}
          tabs={[
            { value: "all", label: `All (${branches.length})` },
            { value: "active", label: `Active (${activeCount})` },
            { value: "inactive", label: `Inactive (${inactiveCount})` },
          ]}
        />
        <Button
          onClick={() => setEditing("new")}
          className="inline-flex items-center gap-1.5"
        >
          <Plus className="size-4" />
          <span>New Branch</span>
        </Button>
      </div>

      <Card className="overflow-hidden rounded-2xl shadow-xs">
        <DataTable
          columns={columns}
          data={visible}
          getRowKey={(b) => b.id}
          loading={loading}
          emptyMessage="No branches found."
        />
      </Card>

      {editing && (
        <BranchFormModal
          key={editing === "new" ? "new" : editing.id}
          branch={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={handleSaveBranch}
        />
      )}

      {settingsBranch && (
        <BranchSettingsModal
          branch={settingsBranch}
          onClose={() => setSettingsBranch(null)}
        />
      )}

      {toggleTarget && (
        <ConfirmDialog
          title={
            toggleTarget.isActive ? "Deactivate Branch" : "Activate Branch"
          }
          message={
            toggleTarget.isActive
              ? `Deactivate "${toggleTarget.name}"? Customers will no longer see it as an active branch.`
              : `Activate "${toggleTarget.name}" so it is available for operations?`
          }
          confirmLabel={toggleTarget.isActive ? "Deactivate" : "Activate"}
          onConfirm={confirmToggleStatus}
          onCancel={() => setToggleTarget(null)}
        />
      )}
    </>
  );
}
