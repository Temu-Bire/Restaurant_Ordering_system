import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowUp,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import FilterTabs from "../../../shared/components/ui/FilterTabs";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";

type AlertFilter = "all" | "out_of_stock" | "low_stock";

export default function AdminAlertsPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<AlertFilter>("all");

  async function loadDashboard() {
    try {
      const res = await getStaffDashboard();
      setLoadError("");
      setData(res);
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Failed to load alerts");
    }
  }

  useEffect(() => {
    void loadDashboard();
    const interval = setInterval(() => {
      void loadDashboard();
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const today = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });

  if (!data) {
    if (loadError) {
      return (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm font-semibold text-rose-500">Failed to load alerts: {loadError}</p>
          <Button size="sm" onClick={() => void loadDashboard()}>Retry</Button>
        </div>
      );
    }
    return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  }

  const stockAlerts = data.stockAlerts ?? {
    lowStock: [],
    outOfStock: [],
  };

  const filteredItems = filter === "all"
    ? [...stockAlerts.outOfStock.map((i) => ({ ...i, alertType: "out_of_stock" as const })), ...stockAlerts.lowStock.map((i) => ({ ...i, alertType: "low_stock" as const }))]
    : filter === "out_of_stock"
    ? stockAlerts.outOfStock.map((i) => ({ ...i, alertType: "out_of_stock" as const }))
    : stockAlerts.lowStock.map((i) => ({ ...i, alertType: "low_stock" as const }));

  const totalAlerts = stockAlerts.lowStock.length + stockAlerts.outOfStock.length;

  return (
    <>
      <PageHeader
        title="Inventory Alerts"
        description={`Stock level monitoring & restocking queue · ${today}`}
      />

      {/* Summary Cards */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 mb-6">
        <StatCard
          label="Total Alerts"
          value={totalAlerts}
          tone={totalAlerts > 0 ? "danger" : "success"}
          icon={<AlertTriangle className="size-5" />}
        />
        <StatCard
          label="Out of Stock"
          value={stockAlerts.outOfStock.length}
          tone="danger"
          icon={<XCircle className="size-5" />}
        />
        <StatCard
          label="Low Stock"
          value={stockAlerts.lowStock.length}
          tone="primary"
          icon={<AlertTriangle className="size-5" />}
        />
        <StatCard
          label="Healthy Items"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          value="—"
        />
      </div>

      {/* Filter Tabs */}
      <div className="mb-5 overflow-x-auto pb-1">
        <FilterTabs
          value={filter}
          onChange={(val) => setFilter(val as AlertFilter)}
          tabs={[
            { value: "all", label: "All Alerts", count: totalAlerts },
            { value: "out_of_stock", label: "Out of Stock", count: stockAlerts.outOfStock.length },
            { value: "low_stock", label: "Low Stock", count: stockAlerts.lowStock.length },
          ]}
        />
      </div>

      {/* Alerts List */}
      <Card className="rounded-2xl shadow-xs overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-center">
            <CheckCircle2 className="size-12 text-emerald-500 mb-3" />
            <div>
              <h3 className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                {filter === "all" ? "No Active Alerts" : `No ${filter.replace("_", " ")} Alerts`}
              </h3>
              <p className="text-sm text-muted">
                {filter === "all"
                  ? "All inventory items are well stocked. Great job!"
                  : `No items currently in "${filter.replace("_", " ")}" status.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredItems.map((item) => (
              <div
                key={`${item.id}-${item.alertType}`}
                className={`flex items-center justify-between p-4 transition-colors hover:bg-surface-secondary/30 ${
                  item.alertType === "out_of_stock" ? "bg-rose-500/3" : "bg-amber-500/3"
                }`}
              >
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <div
                    className={`size-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      item.alertType === "out_of_stock" ? "bg-rose-500/10" : "bg-amber-500/10"
                    }`}
                  >
                    {item.alertType === "out_of_stock" ? (
                      <XCircle className="size-6 text-rose-500" />
                    ) : (
                      <AlertTriangle className="size-6 text-amber-500" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-foreground truncate">{item.name}</span>
                      <Badge
                        variant={item.alertType === "out_of_stock" ? "failed" : "low"}
                        className="text-xs font-bold uppercase"
                      >
                        {item.alertType === "out_of_stock" ? "Out of Stock" : "Low Stock"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      Current:{item.alertType === "out_of_stock" ? (
                        <span className="font-mono font-bold text-foreground">—</span>
                      ) : (
                        <span className="font-mono font-bold text-foreground">{item.stock}</span>
                      )} {item.unit}
                      {item.alertType === "out_of_stock" ? null : item.min !== undefined && (
                        <> / Minimum: <span className="font-mono font-bold text-muted">{item.min}</span> {item.unit}</>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to="/admin/inventory" className="text-xs font-bold text-primary hover:underline">
                    Manage
                  </Link>
                  <Button
                    size="sm"
                    variant={item.alertType === "out_of_stock" ? "danger" : "primary"}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {item.alertType === "out_of_stock" ? (
                      <>
                        <ArrowUp className="size-3.5" />
                        <span>Restock Now</span>
                      </>
                    ) : (
                      <>
                        <ArrowUp className="size-3.5" />
                        <span>Reorder</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent Stock Movements */}
      <Card title="Recent Stock Movements (Audit Trail)" className="mt-6 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-secondary/60 text-muted font-bold border-b border-border">
              <tr>
                <th className="py-3 px-4">Item</th>
                <th className="py-3 px-3">Movement Type</th>
                <th className="py-3 px-3">Quantity Changed</th>
                <th className="py-3 px-3">Reason</th>
                <th className="py-3 px-3">Staff / System</th>
                <th className="py-3 px-4 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.recentActivity && data.recentActivity.length > 0 ? (
                data.recentActivity.map((act) => (
                  <tr key={act.id} className="hover:bg-surface-secondary/30">
                    <td className="py-3 px-4 font-semibold text-foreground">{act.item}</td>
                    <td className="py-3 px-3 font-bold text-muted">{act.type}</td>
                    <td className="py-3 px-3 font-mono font-bold">
                      <span className={act.delta > 0 ? "text-emerald-600" : "text-rose-500"}>
                        {act.delta > 0 ? `+${act.delta}` : act.delta}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-muted truncate max-w-[200px]">—</td>
                    <td className="py-3 px-3">{act.user}</td>
                    <td className="py-3 px-4 text-right text-muted">
                      {formatTimeAgo(act.time)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted">
                    No recent stock movements recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}