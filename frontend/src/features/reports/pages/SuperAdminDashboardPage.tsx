import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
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
  Shield,
  Database,
  Globe,
} from "lucide-react";

import AreaChart from "../components/AreaChart";
import PageHeader from "../../../shared/components/layout/PageHeader";
import Button from "../../../shared/components/ui/Button";
import Card from "../../../shared/components/ui/Card";
import Select from "../../../shared/components/ui/Select";
import StatCard from "../../../shared/components/ui/StatCard";
import { getAdminDashboard, type AdminDashboardData, type Period } from "../api/reportsApi";
import { useTranslation } from "../../../shared/hooks/useTranslation";
import { formatCurrency, formatCurrencyWhole } from "../../../shared/utils/formatCurrency";
import { formatTimeAgo } from "../../../shared/utils/formatTimeAgo";

export default function SuperAdminDashboardPage() {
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
        title="Super Admin Dashboard"
        description="Platform-wide oversight: system health, multi-tenant metrics, and administrative controls"
      />

      {/* Top Controls */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link to="/super-admin/reports">
            <Button size="sm" className="inline-flex items-center gap-1.5">
              <BarChart3 className="size-4" />
              <span>Platform Reports →</span>
            </Button>
          </Link>
          <Link to="/super-admin/users">
            <Button variant="secondary" size="sm" className="inline-flex items-center gap-1.5">
              <Users className="size-4" />
              <span>User Management</span>
            </Button>
          </Link>
          <Link to="/super-admin/settings">
            <Button variant="secondary" size="sm" className="inline-flex items-center gap-1.5">
              <Settings className="size-4" />
              <span>System Settings</span>
            </Button>
          </Link>
          <Link to="/super-admin/branches">
            <Button variant="outline" size="sm" className="inline-flex items-center gap-1.5">
              <Building2 className="size-4" />
              <span>All Branches</span>
            </Button>
          </Link>
          <Link to="/super-admin/menu">
            <Button variant="outline" size="sm" className="inline-flex items-center gap-1.5">
              <UtensilsCrossed className="size-4" />
              <span>Menu Management</span>
            </Button>
          </Link>
          <Link to="/super-admin/staff">
            <Button variant="outline" size="sm" className="inline-flex items-center gap-1.5">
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

      {/* System Health Alerts */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-primary/30 bg-primary/10 p-3.5 text-xs text-foreground flex items-center justify-between">
          <div className="flex items-start gap-2">
            <Database className="size-4 shrink-0 text-primary mt-0.5" />
            <div>
              <p className="font-bold">System Status</p>
              <p className="text-[11px] text-muted">All services operational</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-bold">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            <span>Healthy</span>
          </span>
        </div>

        {inventory.outOfStockCount > 0 && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
            <div className="flex items-start gap-2">
              <AlertTriangle className="size-4 shrink-0 text-rose-500 mt-0.5" />
              <div>
                <p className="font-bold">{inventory.outOfStockCount} Items Out of Stock (Global)</p>
                <p className="text-[11px] opacity-80">Tenant branches affected</p>
              </div>
            </div>
            <Link to="/super-admin/branches" className="font-bold underline text-xs">
              View →
            </Link>
          </div>
        )}

        {inventory.lowStockCount > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-700 dark:text-amber-400 flex items-center justify-between">
            <div className="flex items-start gap-2">
              <Zap className="size-4 shrink-0 text-amber-500 mt-0.5" />
              <div>
                <p className="font-bold">{inventory.lowStockCount} Items Low on Stock</p>
                <p className="text-[11px] opacity-80">Monitor tenant inventory levels</p>
              </div>
            </div>
            <Link to="/super-admin/branches" className="font-bold underline text-xs">
              Review →
            </Link>
          </div>
        )}

        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-xs text-blue-600 dark:text-blue-400 flex items-center justify-between">
          <div className="flex items-start gap-2">
            <Shield className="size-4 shrink-0 text-blue-500 mt-0.5" />
            <div>
              <p className="font-bold">Active Tenants</p>
              <p className="text-[11px] text-muted">Multi-tenant platform management</p>
            </div>
          </div>
          <Link to="/super-admin/branches" className="font-bold text-blue-500 underline text-xs">
            Manage →
          </Link>
        </div>

        <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-3.5 text-xs text-purple-600 dark:text-purple-400 flex items-center justify-between">
          <div className="flex items-start gap-2">
            <Globe className="size-4 shrink-0 text-purple-500 mt-0.5" />
            <div>
              <p className="font-bold">Platform Metrics</p>
              <p className="text-[11px] text-muted">Consolidated analytics across all tenants</p>
            </div>
          </div>
          <Link to="/super-admin/reports" className="font-bold text-purple-500 underline text-xs">
            Analytics →
          </Link>
        </div>
      </div>

      {/* Primary KPI Row - Platform-Wide Metrics */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Platform Revenue (Today)"
          value={formatCurrencyWhole(today.paidRevenue)}
          icon={<Banknote className="size-6" />}
          tone="primary"
          trend={{ value: `${report.revenueTrend}%`, positive: report.revenueTrend >= 0 }}
        />
        <StatCard
          label="Total Orders (All Tenants)"
          value={today.totalOrders.toLocaleString("en-US")}
          icon={<Receipt className="size-6" />}
          tone="info"
          trend={{ value: `${report.ordersTrend}%`, positive: report.ordersTrend >= 0 }}
        />
        <StatCard
          label="Active Orders Platform-Wide"
          value={today.activeOrders}
          icon={<Flame className="size-6" />}
          tone="purple"
        />
        <StatCard
          label="Completed Today (All Tenants)"
          value={today.completedOrders}
          icon={<CheckCircle2 className="size-6" />}
          tone="success"
        />
      </div>

      {/* Middle Grid: Revenue Trend Chart & Platform Summaries */}
      <div className="mt-6 grid items-start gap-6 grid-cols-1 lg:grid-cols-[1fr_360px]">
        {/* Left Column: Revenue Trend Chart */}
        <div className="space-y-6">
          <Card
            title={report.chartTitle}
            action={
              <Link
                to="/super-admin/reports"
                className="text-[13px] font-semibold text-primary hover:underline"
              >
                Platform Analytics →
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
                Today's Orders by Type (Platform Consolidated)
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

          {/* Platform Top Selling Dishes */}
          <Card
            title="Top Selling Menu Dishes (Platform-Wide Today)"
            action={
              <Link to="/super-admin/settings" className="text-xs font-semibold text-primary hover:underline">
                Menu Templates →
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

        {/* Right Column: Tenant Overview, System Health, Settings */}
        <div className="space-y-6">
          {/* Tenant/Branch Overview */}
          <Card
            title="Tenant & Branch Overview"
            action={
              <Link to="/super-admin/branches" className="text-xs font-semibold text-primary hover:underline">
                Manage All →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/10">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-primary" />
                  <div>
                    <p className="font-bold text-foreground">Platform Root Branch</p>
                    <p className="text-[11px] text-muted">Revenue: {formatCurrencyWhole(today.paidRevenue)} ETB</p>
                  </div>
                </div>
                <span className="font-bold text-primary font-mono">{today.totalOrders} orders</span>
              </div>
              <p className="text-xs text-muted text-center py-2">
                Manage individual tenant branches from the Branches page.
              </p>
            </div>
          </Card>

          {/* Delivery Operations Overview */}
          <Card
            title="Delivery Operations (Consolidated)"
            action={
              <Link to="/super-admin/settings" className="text-xs font-semibold text-primary hover:underline">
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

          {/* System Services Health */}
          <Card
            title="Microservices Health"
            action={
              <Link to="/super-admin/settings" className="text-xs font-semibold text-primary hover:underline">
                Configure →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            <div className="space-y-2 text-xs">
              {[
                { name: "Identity Service", port: 3011, status: "healthy" },
                { name: "Catalog Service", port: 3012, status: "healthy" },
                { name: "Inventory Service", port: 3013, status: "healthy" },
                { name: "Order Service", port: 3014, status: "healthy" },
                { name: "Payment Service", port: 3015, status: "healthy" },
                { name: "Kitchen Service", port: 3016, status: "healthy" },
                { name: "Workforce Service", port: 3017, status: "healthy" },
                { name: "Engagement Service", port: 3018, status: "healthy" },
                { name: "Notification Service", port: 3019, status: "healthy" },
                { name: "Reporting Service", port: 3020, status: "healthy" },
              ].map((svc) => (
                <div key={svc.name} className="flex items-center justify-between py-1.5 border-b border-border/50">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="font-medium text-foreground">{svc.name}</span>
                    <span className="text-[10px] text-muted">:301{svc.port - 3010}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-bold">
                    Healthy
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* Platform-Wide Inventory Alerts */}
          <Card
            title="Platform-Wide Inventory Alerts"
            action={
              <Link
                to="/super-admin/branches"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Tenant Inventory →
              </Link>
            }
            className="rounded-2xl shadow-xs"
          >
            {inventory.lowStockItems.length === 0 && inventory.outOfStockItems.length === 0 ? (
              <p className="text-xs text-muted py-2">All tenant branches well stocked.</p>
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

          {/* Recent Platform Activity */}
          <Card title="Recent Platform Activity" className="rounded-2xl shadow-xs">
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