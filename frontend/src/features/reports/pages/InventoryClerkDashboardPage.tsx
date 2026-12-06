import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Zap,
  Coins,
  History,
} from "lucide-react";

import PageHeader from "../../../shared/components/layout/PageHeader";
import Card from "../../../shared/components/ui/Card";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import StatCard from "../../../shared/components/ui/StatCard";
import { getStaffDashboard, type StaffDashboardData } from "../api/reportsApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";
import type { Ingredient } from "../../inventory/types";

export default function InventoryClerkDashboardPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<StaffDashboardData | null>(null);
  const [selectedItem, setSelectedItem] = useState<Ingredient | null>(null);

  async function loadDashboard() {
    try {
      const res = await getStaffDashboard();
      setData(res);
    } catch (err) {
      console.error(err);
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

  if (!data) return <p className="py-10 text-center text-muted">{t("loading")}</p>;

  const stockAlerts = data.stockAlerts ?? {
    lowStock: [],
    outOfStock: [],
  };

  const totalAlerts = stockAlerts.lowStock.length + stockAlerts.outOfStock.length;

  return (
    <>
      <PageHeader
        title="Inventory Dashboard"
        description={`Stock monitoring & movement tracking · ${today}`}
      />

      {/* Critical Alerts Banner */}
      {totalAlerts > 0 && (
        <div className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs font-semibold text-rose-700 dark:text-rose-400 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="size-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">
                {stockAlerts.outOfStock.length > 0 && `${stockAlerts.outOfStock.length} items OUT OF STOCK. `}
                {stockAlerts.lowStock.length > 0 && `${stockAlerts.lowStock.length} items LOW ON STOCK.`}
              </p>
              <p className="text-[11px] opacity-80">
                Immediate action required to prevent menu items from becoming unavailable.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/inventory-clerk/inventory" className="text-xs font-bold underline">
              Manage Inventory →
            </Link>
            <Link to="/inventory-clerk/alerts" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold">
              <AlertTriangle className="size-3.5" />
              <span>View Alerts</span>
            </Link>
          </div>
        </div>
      )}

      {/* Inventory KPI Cards */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 mb-6">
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
          label="In Stock"
          tone="success"
          icon={<CheckCircle2 className="size-5" />}
          value={data.tables?.total || 0}
        />
        <StatCard
          label="Total Valuation"
          tone="info"
          icon={<Coins className="size-5" />}
          value="—"
        />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left Column: Critical Stock Items */}
        <section className="space-y-6">
          {/* Out of Stock Items */}
          {stockAlerts.outOfStock.length > 0 && (
            <Card
              title={
                <span className="flex items-center gap-2">
                  <XCircle className="size-5 text-rose-500" />
                  <span>Out of Stock ({stockAlerts.outOfStock.length})</span>
                </span>
              }
              className="rounded-2xl shadow-xs border-l-4 border-rose-500"
            >
              <div className="space-y-2">
                {stockAlerts.outOfStock.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-rose-500/5 border border-rose-500/10"
                  >
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded-lg bg-rose-500/10 flex items-center justify-center">
                        <XCircle className="size-5 text-rose-500" />
                      </div>
                      <div>
                        <p className="font-bold text-foreground">{item.name}</p>
                        <p className="text-xs text-muted">{item.unit}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">OUT OF STOCK</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedItem(item as any);
                          // Navigate to inventory page with filter
                        }}
                        className="text-xs"
                      >
                        Restock
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Low Stock Items */}
          {stockAlerts.lowStock.length > 0 && (
            <Card
              title={
                <span className="flex items-center gap-2">
                  <AlertTriangle className="size-5 text-amber-500" />
                  <span>Low Stock ({stockAlerts.lowStock.length})</span>
                </span>
              }
              className="rounded-2xl shadow-xs border-l-4 border-amber-500"
            >
              <div className="space-y-2">
                {stockAlerts.lowStock.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-amber-500/5 border border-amber-500/10"
                  >
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                        <AlertTriangle className="size-5 text-amber-500" />
                      </div>
                      <div>
                        <p className="font-bold text-foreground">{item.name}</p>
                        <p className="text-xs text-muted">{item.stock} / {item.min} {item.unit}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">LOW</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedItem(item as any);
                        }}
                        className="text-xs"
                      >
                        Restock
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {totalAlerts === 0 && (
            <Card className="rounded-2xl shadow-xs border-l-4 border-emerald-500">
              <div className="flex items-center justify-center py-8 text-center">
                <CheckCircle2 className="size-12 text-emerald-500 mb-3" />
                <div>
                  <h3 className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                    All Stock Levels Healthy
                  </h3>
                  <p className="text-sm text-muted">
                    No items are currently low or out of stock. Good job!
                  </p>
                </div>
              </div>
            </Card>
          )}
        </section>

        {/* Right Column: Quick Actions & Recent Movements */}
        <section className="space-y-6">
          {/* Quick Actions */}
          <Card title="Quick Actions" className="rounded-2xl shadow-xs space-y-2">
            <Link to="/inventory-clerk/inventory" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Package className="size-4" />
                <span>Full Inventory Management</span>
              </Button>
            </Link>
            <Link to="/inventory-clerk/alerts" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <AlertTriangle className="size-4" />
                <span>View All Alerts & History</span>
              </Button>
            </Link>
            <Link to="/inventory-clerk/inventory" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <ArrowUp className="size-4" />
                <span>Record Stock Receiving</span>
              </Button>
            </Link>
            <Link to="/inventory-clerk/inventory" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Trash2 className="size-4" />
                <span>Record Waste/Spoilage</span>
              </Button>
            </Link>
            <Link to="/inventory-clerk/inventory" className="block">
              <Button variant="outline" className="w-full justify-start gap-2">
                <ArrowDown className="size-4" />
                <span>Perform Stock Count</span>
              </Button>
            </Link>
          </Card>

          {/* Recent Stock Movements */}
          <Card title="Recent Stock Movements" className="rounded-2xl shadow-xs">
            <div className="space-y-2 text-xs">
              {data.recentActivity && data.recentActivity.length > 0 ? (
                data.recentActivity.map((act) => (
                  <div key={act.id} className="flex justify-between items-center py-2 border-b border-border/40 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span
                        className={`size-2 rounded-full ${
                          act.delta > 0 ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      />
                      <div>
                        <span className="font-bold text-foreground block">{act.item}</span>
                        <span className="text-muted">{act.type} by {act.user}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`font-mono font-bold ${act.delta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                        {act.delta > 0 ? `+${act.delta}` : act.delta}
                      </span>
                      <span className="block text-[10px] text-muted">{formatTimeAgo(act.time)}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted py-2">No recent movements.</p>
              )}
            </div>
          </Card>
        </section>
      </div>
    </>
  );
}