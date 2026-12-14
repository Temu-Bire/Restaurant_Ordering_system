import { useEffect, useState } from "react";
import { ChefHat, Plus, Trash2 } from "lucide-react";
import PageHeader from "../../../shared/components/layout/PageHeader";
import Button from "../../../shared/components/ui/Button";
import Input from "../../../shared/components/ui/Input";
import Select from "../../../shared/components/ui/Select";
import Badge from "../../../shared/components/ui/Badge";
import {
  createStation,
  deleteStation,
  listStations,
  updateStation,
  type KitchenStation,
  type StationType,
} from "../api/kitchenApi";

const STATION_TYPES: StationType[] = [
  "GENERAL",
  "GRILL",
  "FRYER",
  "SALAD",
  "DESSERT",
  "DRINKS",
  "PREP",
  "PASTRY",
];

const inputClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40";

export default function StationsPage() {
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<StationType>("GENERAL");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  async function load() {
    try {
      setLoadError("");
      setStations(await listStations());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load stations");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setActionError("");
    try {
      await createStation({
        name: name.trim(),
        type,
        displayOrder: Number(displayOrder) || 0,
      });
      setName("");
      setDisplayOrder("0");
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to create station");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(station: KitchenStation) {
    setActionError("");
    try {
      await updateStation(station.id, { isActive: !station.isActive });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update station");
    }
  }

  async function remove(station: KitchenStation) {
    if (!window.confirm(`Delete station "${station.name}"?`)) return;
    setActionError("");
    try {
      await deleteStation(station.id);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete station");
    }
  }

  if (loading) return <p className="py-10 text-center text-muted">Loading stations…</p>;

  return (
    <>
      <PageHeader
        title="Kitchen Stations"
        description="Manage preparation stations chefs filter tickets by"
      />

      {loadError && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <span>Failed to load stations: {loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      <div className="mb-6 rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
          <Plus className="size-4" /> New station
        </h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_120px_auto]">
          <Input label="Station name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Grill Station 1" />
          <Select
            value={type}
            onChange={(e) => setType(e.target.value as StationType)}
            options={STATION_TYPES.map((t) => ({ value: t, label: t }))}
          />
          <input
            className={inputClass}
            type="number"
            min={0}
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            aria-label="Display order"
          />
          <Button onClick={() => void create()} disabled={!name.trim() || busy}>
            Add station
          </Button>
        </div>
        {actionError && <p className="mt-3 text-sm text-rose-600">{actionError}</p>}
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-3 font-medium">Station</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Order</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {stations.map((station) => (
              <tr key={station.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <ChefHat className="size-4 text-muted" />
                    {station.name}
                  </span>
                </td>
                <td className="px-4 py-3 text-muted">{station.type}</td>
                <td className="px-4 py-3 text-muted">{station.displayOrder}</td>
                <td className="px-4 py-3">
                  <Badge variant={station.isActive ? "active" : "neutral"}>
                    {station.isActive ? "Active" : "Inactive"}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => void toggleActive(station)}>
                      {station.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => void remove(station)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {stations.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No stations yet. Create the first station above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
