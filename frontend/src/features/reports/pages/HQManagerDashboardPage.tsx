import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Package,
  AlertTriangle,
  Zap,
  Flame,
  Banknote,
  Receipt,
  CheckCircle2,
  UtensilsCrossed,
  ShoppingBag,
  Truck,
  XCircle,
  Users,
  Building2,
  Settings,
  FileText,
  TrendingUp,
  MapPin,
} from "lucide-react";

import AreaChart from "../components/AreaChart";
import PageHeader from "../../../shared/components/layout/PageHeader";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import Select from "../../../shared/components/ui/Select";
import StatCard from "../../../shared/components/ui/StatCard";
import { getAdminDashboard, type AdminDashboardData, type Period } from "../api/reportsApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatCurrency, formatCurrencyWhole } from "../../../shared/utils/formatCurrency";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";

export default function HQManagerDashboardPage() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>("weekly");
  const [data, setData] = useState<AdminDashboardData | null>(null);

  const periodOptions: { value: Period; label: string }[] = [
    { value: "daily", label: "This Week (Daily)" },
    { value: "weekly", label: "This Month (Weekly)" },
    { value: "monthly", label: "Last 6 Months (Monthly)" },
  ];

  useEffect(() => {
    getAdminDashboard(period).then(setData).catch(console.error);
  }, [period]);

  if (!data) return <p className="py-10 text-center text-muted">{t("loading")}</p>;

  const today = data.today;
  const inventory = data.inventory;
  const delivery = data.delivery;
  const report = data.report;

  return (
    <>
      <PageHeader
        title="HQ Manager Dashboard"
        description="Multi-branch performance, consolidated sales, and operational oversight"
      />

      {/* Top Controls */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link to="/hq-manager/reports">
            <Button size="sm" className="inline-flex items-center gap-1.5">
              <BarChart3 className="size-4" />
              <span>Consolidated Reports →</span>
            </Button>
          </Link>
          <Link to="/hq-manager/branches">
            <Button variant="secondary" size="sm" className="inline-flex items-center gap-1.5">
              <Building2 className="size-4" />
              <span>Branch Overview</span>
            </Button>
          </Link>
          <Link to="/hq-manager/staff">
            <Button variant="secondary" size="sm" className="inline-flex items-center gap-1.5">
              <Users className="size-4" />
              <span>Staff Management</span>
            </Button>
          </Link>
        </div>

        <div className="w-full sm:w-56">
          <Select
            aria-label="Period"
            value={period}
            options={periodOptions}
            onChange={(e) => setPeriod(e.target.value as Period)}
          />
        </div>
      </div>

      {/* System-Wide Alerts */}
      {(inventory.outOfStockCount > 0 || inventory.lowStockCount > 0 || today.activeOrders > 0) && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {inventory.outOfStockCount > 0 && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
              <div className="flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 text-rose-500 mt-0.5" />
                <div>
                  <p className="font-bold">{inventory.outOfStockCount} Items Out of Stock (System-Wide)</p>
                  <p className="text-[11px] opacity-80">Branches affected - immediate attention needed</p>
                </div>
              </div>
              <Link to="/hq-manager/branches" className="font-bold underline text-xs">
                View Branches →
              </Link>
            </div>
          )}

          {inventory.lowStockCount > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-400 flex items-center justify-between">
              <div className="flex items-start gap-2">
                <Zap className="size-4 shrink-0 text-amber-500 mt-0.5" />
                <div>
                  <p className="font-bold">{inventory.lowStockCount} Items Low on Stock</p>
                  <p className="text-[11px] opacity-80">Monitor branches approaching thresholds</p>
                </div>
              </div>
              <Link to="/hq-manager/branches" className="font-bold underline text-xs">
                Review →
              </Link>
            </div>
          )}

          <div className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 text-xs text-foreground flex items-center justify-between">
            <div className="flex items-start gap-2">
              <Flame className="size-4 shrink-0 text-primary mt-0.5" />
              <div>
                <p className="font-bold">{today.activeOrders} Active Orders (All Branches)</p>
                <p className="text-[11px] text-muted">Kitchen operations across the network</p>
              </div>
            </div>
            <Link to="/hq-manager/branches" className="font-bold text-primary underline text-xs">
              Live View →
            </Link>
          </div>

          <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs text-blue-600 dark:text-blue-400 flex items-center justify-between">
            <div className="flex items-start gap-2">
              <Building2 className="size-4 shrink-0 text-blue-500 mt-0.5" />
              <div>
                <p className="font-bold">Branch Performance</p>
                <p className="text-[11px] text-muted">Monitor individual branch metrics</p>
              </div>
            </div>
            <Link to="/hq-manager/branches" className="font-bold text-blue-500 underline text-xs">
              Branches →
            </Link>
          </div>
        </div>
      )}

      {/* Primary KPI Row - Consolidated Metrics */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Consolidated Revenue (Today)"
          value={formatCurrencyWhole(today.paidRevenue)}
          icon={<Banknote className="size-6" />}
          tone="primary"
          trend={{ value: `${report.revenueTrend}%`, positive: report.revenueTrend >= 0 }}
        />
        <StatCard
          label="Total Orders (All Branches)"
          value={today.totalOrders.toLocaleString("en-US")}
          icon={<Receipt className="size-6" />}
          tone="info"
          trend={{ value: `${report.ordersTrend}%`, positive: report.ordersTrend >= 0 }}
        />
        <StatCard
          label="Active Orders Network-Wide"
          value={today.activeOrders}
          icon={<Flame className="size-6" />}
          tone="purple"
        />
        <StatCard
          label="Completed Today (All Branches)"
          value={today.completedOrders}
          icon={<CheckCircle2 className="size-6" />}
          tone="success"
        />
      </div>

      {/* Middle Grid: Revenue Trend Chart & Operational Summaries */}
      <div className="mt-6 grid items-start gap-6 grid-cols-1 lg:grid-cols-[1fr_360px]">
        {/* Left Column: Revenue Trend Chart + Order Types */}
        <div className="space-y-6">
          <Card
            title={report.chartTitle}
            action={
              <Link
                to="/hq-manager/reports"
                className="text-[13px] font-semibold text-primary hover:underline"
              >
                Detailed Reports →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="w-full overflow-hidden">
              <AreaChart labels={report.labels} values={report.values} />
            </div>

            {/* Orders By Type Cards */}
            <div className="mt-6 border-t border-border pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted mb-3">
                Today's Orders by Type (Consolidated)
              </h4>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-border bg-surface-secondary/40 p-3 text-center">
                  <UtensilsCrossed className="size-5 mx-auto text-primary mb-1" />
                  <p className="text-xs font-semibold text-muted">Dine-in</p>
                  <p className="text-base font-black text-foreground">{today.ordersByType.dineIn}</p>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary/40 p-3 text-center">
                  <ShoppingBag className="size-5 mx-auto text-amber-500 mb-1" />
                  <p className="text-xs font-semibold text-muted">Takeaway</p>
                  <p className="text-base font-black text-foreground">{today.ordersByType.takeaway}</p>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary/40 p-3 text-center">
                  <Truck className="size-5 mx-auto text-blue-500 mb-1" />
                  <p className="text-xs font-semibold text-muted">Delivery</p>
                  <p className="text-base font-black text-foreground">{today.ordersByType.delivery}</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Top Selling Dishes Network-Wide */}
          <Card
            title="Top Selling Menu Dishes (Network-Wide Today)"
            action={
              <Link to="/hq-manager/menu" className="text-xs font-semibold text-primary hover:underline">
                Menu Management →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            {data.topSelling.length === 0 ? (
              <p className="text-xs text-muted py-4 text-center">No dishes sold yet today.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.topSelling.map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="size-5 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px]">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-foreground">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-muted">{item.quantity} sold</span>
                      <span className="font-mono font-bold text-primary">
                        {formatCurrency(item.revenue)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Branch Performance, Delivery, Inventory */}
        <div className="space-y-6">
          {/* Branch Performance Overview */}
          <Card
            title="Branch Performance Snapshot"
            action={
              <Link to="/hq-manager/branches" className="text-xs font-semibold text-primary hover:underline">
                All Branches →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/10">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-primary" />
                  <div>
                    <p className="font-bold text-foreground">This Branch</p>
                    <p className="text-[11px] text-muted">Revenue: {formatCurrencyWhole(today.paidRevenue)} ETB</p>
                  </div>
                </div>
                <span className="font-bold text-primary font-mono">{today.totalOrders} orders</span>
              </div>
              <p className="text-xs text-muted text-center py-2">
                Select a branch from the Branch Overview page to see detailed metrics.
              </p>
            </div>
          </Card>

          {/* Delivery Operations Overview */}
          <Card
            title="Delivery Operations (Consolidated)"
            action={
              <Link to="/hq-manager/settings" className="text-xs font-semibold text-primary hover:underline">
                Configure →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-border">
                <span className="text-muted">Total Delivery Orders:</span>
                <span className="font-bold text-foreground">{delivery.totalToday}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border">
                <span className="text-muted">Active Deliveries:</span>
                <span className="font-bold text-primary">{delivery.activeDeliveries}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border">
                <span className="text-muted">Completed Deliveries:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {delivery.deliveredToday}
                </span>
              </div>
              <div className="flex justify-between py-1 pt-2">
                <span className="text-muted font-bold">Delivery Fees Collected:</span>
                <span className="font-bold text-primary font-mono">
                  {formatCurrency(delivery.feesCollectedToday)}
                </span>
              </div>
            </div>
          </Card>

          {/* System-Wide Low Stock Alerts */}
          <Card
            title="System-Wide Inventory Alerts"
            action={
              <Link
                to="/hq-manager/branches"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Branch Inventory →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            {inventory.lowStockItems.length === 0 && inventory.outOfStockItems.length === 0 ? (
              <p className="text-xs text-muted py-2">All branches well stocked.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {inventory.outOfStockItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between text-rose-500">
                    <span className="font-bold truncate max-w-[160px] inline-flex items-center gap-1.5">
                      <XCircle className="size-3.5 shrink-0" />
                      <span>{item.name}</span>
                    </span>
                    <span className="font-bold">OUT OF STOCK</span>
                  </li>
                ))}
                {inventory.lowStockItems.slice(0, 4).map((item) => (
                  <li key={item.id} className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                    <span className="font-semibold truncate max-w-[160px] inline-flex items-center gap-1.5">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>{item.name}</span>
                    </span>
                    <span>{item.stock} / {item.min} {item.unit}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Recent Activity Network-Wide */}
          <Card title="Recent Network Activity" className="rounded-2xl shadow-xs">
            <div className="space-y-2 text-xs">
              {data.recentActivity.map((act) => (
                <div key={act.id} className="flex justify-between items-center py-1 border-b border-border/50 text-[11px]">
                  <div>
                    <span className="font-bold text-foreground block">{act.item}</span>
                    <span className="text-muted">{act.type} by {act.user}</span>
                  </div>
                  <div className="text-right">
                    <span className={`font-mono font-bold ${act.delta > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}`}>
                      {act.delta > 0 ? `+${act.delta}` : act.delta}
                    </span>
                    <span className="block text-[10px] text-muted">{formatTimeAgo(act.time)}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}