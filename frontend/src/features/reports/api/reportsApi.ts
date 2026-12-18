import { api } from "../../../lib/apiClient";
import { mapApiOrderToOrder } from "../../orders/api/ordersApi";
import type {
  AdminDashboardData,
  AnalyticsData,
  AnalyticsFilterParams,
  Period,
  StaffDashboardData,
} from "../types";

export type {
  AdminDashboardData,
  AnalyticsData,
  AnalyticsFilterParams,
  Period,
  StaffDashboardData,
};

export async function getAdminDashboard(period: Period = "weekly"): Promise<AdminDashboardData> {
  const res = await api.reporting.get<AdminDashboardData>(`/reports/dashboard/admin?period=${period}`);
  return {
    ...res,
    recentOrders: Array.isArray(res.recentOrders)
      ? res.recentOrders.map((o) => mapApiOrderToOrder(o as unknown as Parameters<typeof mapApiOrderToOrder>[0]))
      : [],
  };
}

export async function getStaffDashboard(): Promise<StaffDashboardData> {
  const res = await api.reporting.get<StaffDashboardData>("/reports/dashboard/staff");
  const normalizeList = (arr?: unknown[]) =>
    Array.isArray(arr)
      ? arr.map((o) => mapApiOrderToOrder(o as Parameters<typeof mapApiOrderToOrder>[0]))
      : [];

  return {
    ...res,
    orders: {
      pending: normalizeList(res.orders?.pending),
      preparing: normalizeList(res.orders?.preparing),
      ready: normalizeList(res.orders?.ready),
      outForDelivery: normalizeList(res.orders?.outForDelivery),
      recent: normalizeList(res.orders?.recent),
    },
    recentOrders: normalizeList(res.recentOrders),
  };
}

interface OverviewResponse {
  totalSales: string;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  avgOrderValue: string;
  totalPayments: string;
}

interface OrderStatRow {
  totalOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  preparingOrders: number;
  readyOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  servedOrders: number;
  pickedUpOrders: number;
  outForDeliveryOrders: number;
  deliveredOrders: number;
  dineInOrders: number;
  takeawayOrders: number;
  deliveryOrders: number;
  deliveryFees?: number;
}

interface CategoryRow {
  categoryName: string;
  totalRevenue: string;
  totalQuantity: number;
  itemCount: number;
}

interface TopItemRow {
  foodName: string;
  categoryName?: string;
  totalQuantitySold: number;
  totalRevenue: string;
}

interface RawIngredient {
  id: string;
  name: string;
  stock: number;
  minimum: number;
  unit: string;
  unitCost: number;
  stockStatus: string;
}

interface RawMovement {
  id: string;
  ingredientId: string;
  ingredientName?: string | null;
  unit?: string | null;
  type: string;
  quantityChanged: number;
  reason?: string | null;
  userName?: string | null;
  date: string;
}

function resolveRange(filters: AnalyticsFilterParams): { start: string; end: string } {
  const now = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  switch (filters.period) {
    case "today":
      return { start: iso(now), end: iso(now) };
    case "yesterday": {
      const y = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      return { start: iso(y), end: iso(y) };
    }
    case "week":
      return { start: iso(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)), end: iso(now) };
    case "year":
      return { start: iso(new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)), end: iso(now) };
    case "custom":
      return {
        start: filters.startDate ?? iso(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)),
        end: filters.endDate ?? iso(now),
      };
    case "month":
    default:
      return { start: iso(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)), end: iso(now) };
  }
}

const sum = (rows: OrderStatRow[], key: keyof OrderStatRow) =>
  rows.reduce((acc, r) => acc + (r[key] ?? 0), 0);

export async function getAnalytics(filters: AnalyticsFilterParams): Promise<AnalyticsData> {
  const { start, end } = resolveRange(filters);
  const rangeQuery = `startDate=${start}&endDate=${end}`;

  const [overview, stats, categories, top, least, ingredients, movements] =
    await Promise.all([
      api.reporting.get<OverviewResponse>(`/reports/overview?${rangeQuery}`),
      api.reporting.get<OrderStatRow[]>(`/reports/orders/statistics?${rangeQuery}`),
      api.reporting.get<CategoryRow[]>(`/reports/menu/categories?${rangeQuery}`).catch(() => [] as CategoryRow[]),
      api.reporting.get<TopItemRow[]>(`/reports/menu/top?limit=5&${rangeQuery}`).catch(() => [] as TopItemRow[]),
      api.reporting.get<TopItemRow[]>(`/reports/menu/least?limit=5&${rangeQuery}`).catch(() => [] as TopItemRow[]),
      api.catalog.get<RawIngredient[]>("/inventory").catch(() => [] as RawIngredient[]),
      api.catalog.get<RawMovement[]>("/inventory/movements?limit=20").catch(() => [] as RawMovement[]),
    ]);

  const totalSales = Number(overview.totalSales ?? 0);
  const paidRevenue = Number(overview.totalPayments ?? 0);
  const totalOrders = overview.totalOrders ?? sum(stats, "totalOrders");

  const byTypeRaw = [
    { type: "Dine-In", count: sum(stats, "dineInOrders") },
    { type: "Takeaway", count: sum(stats, "takeawayOrders") },
    { type: "Delivery", count: sum(stats, "deliveryOrders") },
  ];
  const salesByOrderType = byTypeRaw.map((t) => ({
    type: t.type,
    count: t.count,
    revenue: totalOrders > 0 ? Math.round((totalSales * t.count) / totalOrders) : 0,
  }));

  const costById = new Map(ingredients.map((i) => [i.id, i.unitCost]));
  const received = movements.filter((m) => m.type === "PURCHASE" || m.type === "RECEIVE");
  const waste = movements.filter((m) => m.type === "WASTE");
  const movementValue = (rows: RawMovement[]) =>
    rows.reduce((acc, m) => acc + Math.abs(m.quantityChanged) * (costById.get(m.ingredientId) ?? 0), 0);

  const inventoryItems = ingredients.map((i) => ({
    id: i.id,
    name: i.name,
    category: "",
    stock: i.stock,
    minimum: i.minimum,
    unit: i.unit,
    unitCost: i.unitCost,
    totalValue: i.stock * i.unitCost,
    status: i.stockStatus,
  }));

  const deliveredCount = sum(stats, "deliveredOrders");
  const outForDeliveryCount = sum(stats, "outForDeliveryOrders");

  return {
    period: filters.period ?? "month",
    dateRange: { start, end },
    sales: {
      totalSales,
      paidRevenue,
      foodSales: totalSales,
      deliveryFeesCollected: sum(stats, "deliveryFees"),
      taxCollected: 0,
      ordersCount: totalOrders,
      averageOrderValue: Number(overview.avgOrderValue ?? 0),
      salesByOrderType,
      salesByCategory: categories.map((c) => ({
        category: c.categoryName,
        count: c.totalQuantity,
        revenue: Number(c.totalRevenue),
      })),
    },
    orders: {
      totalOrders,
      completedOrders: overview.completedOrders ?? sum(stats, "completedOrders"),
      cancelledOrders: overview.cancelledOrders ?? sum(stats, "cancelledOrders"),
      pendingOrders: sum(stats, "pendingOrders") + sum(stats, "confirmedOrders"),
      byStatus: [
        { status: "PENDING", count: sum(stats, "pendingOrders") },
        { status: "CONFIRMED", count: sum(stats, "confirmedOrders") },
        { status: "PREPARING", count: sum(stats, "preparingOrders") },
        { status: "READY", count: sum(stats, "readyOrders") },
        { status: "OUT_FOR_DELIVERY", count: outForDeliveryCount },
        { status: "DELIVERED", count: deliveredCount },
        { status: "COMPLETED", count: sum(stats, "completedOrders") },
        { status: "CANCELLED", count: sum(stats, "cancelledOrders") },
      ].filter((s) => s.count > 0),
      byType: byTypeRaw.map((t) => ({ type: t.type, count: t.count })),
    },
    inventory: {
      totalInventoryValue: inventoryItems.reduce((acc, i) => acc + i.totalValue, 0),
      lowStockCount: ingredients.filter((i) => i.stockStatus === "low_stock").length,
      outOfStockCount: ingredients.filter((i) => i.stockStatus === "out_of_stock").length,
      stockReceivedQty: received.reduce((acc, m) => acc + m.quantityChanged, 0),
      stockReceivedValue: movementValue(received),
      ingredientConsumedQty: 0,
      wasteQty: waste.reduce((acc, m) => acc + Math.abs(m.quantityChanged), 0),
      wasteValue: movementValue(waste),
      items: inventoryItems,
      recentMovements: movements.map((m) => ({
        id: m.id,
        ingredientName: m.ingredientName ?? "",
        type: m.type,
        delta: m.quantityChanged,
        unit: m.unit ?? "",
        reason: m.reason ?? "",
        userName: m.userName ?? "System",
        date: m.date,
      })),
    },
    popularItems: {
      bestSelling: top.map((i) => ({
        name: i.foodName,
        category: i.categoryName ?? "",
        quantity: i.totalQuantitySold,
        revenue: Number(i.totalRevenue),
      })),
      leastSelling: least.map((i) => ({
        name: i.foodName,
        category: i.categoryName ?? "",
        quantity: i.totalQuantitySold,
        revenue: Number(i.totalRevenue),
      })),
    },
    delivery: {
      totalDeliveryOrders: sum(stats, "deliveryOrders"),
      deliveryFeesCollected: sum(stats, "deliveryFees"),
      byStatus: [
        { status: "OUT_FOR_DELIVERY", count: outForDeliveryCount },
        { status: "DELIVERED", count: deliveredCount },
      ].filter((s) => s.count > 0),
      averageDistanceKm: 0,
    },
  };
}
