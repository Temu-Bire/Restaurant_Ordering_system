import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client-reporting';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ReportFilterDto,
  SalesOverviewResponse,
  DailySalesResponse,
  BranchSalesResponse,
  OrderStatisticsResponse,
  MenuItemSalesResponse,
  PaymentStatisticsResponse,
  InventoryAlertResponse,
  TopMenuItemResponse,
  SalesTrendResponse,
} from './dto/report.dto.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // Helper to convert Decimal to string
  private toDecimalString(value: any): string {
    if (value === null || value === undefined) return '0.00';
    return value.toString();
  }

  // Helper to get date range in Addis Ababa timezone (UTC+3)
  private getDateRange(filter: ReportFilterDto): { start: Date; end: Date } {
    const now = new Date();
    // Default to last 30 days
    const defaultEnd = new Date(now.getTime() + 3 * 60 * 60 * 1000); // Add 3 hours for Addis Ababa
    const defaultStart = new Date(defaultEnd.getTime() - 30 * 24 * 60 * 60 * 1000);

    let start = filter.startDate ? new Date(filter.startDate) : defaultStart;
    let end = filter.endDate ? new Date(filter.endDate) : defaultEnd;

    // Set to start/end of day in UTC
    start.setUTCHours(0, 0, 0, 0);
    end.setUTCHours(23, 59, 59, 999);

    // Adjust for Addis Ababa timezone (UTC+3)
    // The date stored in DB is already normalized, so we just use the dates as-is
    return { start, end };
  }

  private assertReportsAccess(userRole: string) {
    if (userRole !== 'ADMIN') {
      throw new ForbiddenException('Insufficient permissions to access reports');
    }
  }

  private async fetchLowStock(authorization?: string) {
    const catalogUrl = (process.env.CATALOG_SERVICE_URL ?? 'http://localhost:3012/api').replace(/\/$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const res = await fetch(`${catalogUrl}/inventory/low-stock`, {
        headers: authorization ? { Authorization: authorization } : {},
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const body: any = await res.json().catch(() => []);
      return Array.isArray(body) ? body : [];
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  // ============================================================================
  // Sales Analytics
  // ============================================================================

  async getSalesOverview(filter: ReportFilterDto, userId: string, userRole: string): Promise<SalesOverviewResponse> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    // Build branch filter
    const branchFilter = {};

    // Current period
    const currentPeriod = await this.prisma.dailySales.aggregate({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      _sum: {
        totalSales: true,
        totalOrders: true,
        completedOrders: true,
        cancelledOrders: true,
      },
    });

    // Previous period (same duration before start)
    const periodMs = end.getTime() - start.getTime();
    const prevStart = new Date(start.getTime() - periodMs);
    const prevEnd = new Date(start.getTime() - 1);

    const previousPeriod = await this.prisma.dailySales.aggregate({
      where: {
        ...branchFilter,
        date: { gte: prevStart, lte: prevEnd },
      },
      _sum: {
        totalSales: true,
      },
    });

    const totalSales = currentPeriod._sum.totalSales ? Number(currentPeriod._sum.totalSales) : 0;
    const totalOrders = currentPeriod._sum.totalOrders || 0;
    const completedOrders = currentPeriod._sum.completedOrders || 0;
    const cancelledOrders = currentPeriod._sum.cancelledOrders || 0;
    const prevTotalSales = previousPeriod._sum.totalSales ? Number(previousPeriod._sum.totalSales) : 0;

    const avgOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0;
    const salesGrowthPercent = prevTotalSales > 0
      ? ((totalSales - prevTotalSales) / prevTotalSales) * 100
      : 0;

    // Get total payments for the period
    const paymentStats = await this.prisma.paymentStatistics.aggregate({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      _sum: {
        cashAmount: true,
        cardAmount: true,
        mobileAmount: true,
        refundAmount: true,
      },
    });

    const totalPayments = (
      Number(paymentStats._sum.cashAmount || 0) +
      Number(paymentStats._sum.cardAmount || 0) +
      Number(paymentStats._sum.mobileAmount || 0) -
      Number(paymentStats._sum.refundAmount || 0)
    );

    return {
      totalSales: this.toDecimalString(totalSales),
      totalOrders,
      completedOrders,
      cancelledOrders,
      avgOrderValue: this.toDecimalString(avgOrderValue),
      totalPayments: this.toDecimalString(totalPayments),
      salesGrowthPercent: Math.round(salesGrowthPercent * 100) / 100,
      period: filter.startDate && filter.endDate
        ? `${filter.startDate} to ${filter.endDate}`
        : 'Last 30 days',
    };
  }

  async getDailySales(filter: ReportFilterDto, userId: string, userRole: string): Promise<DailySalesResponse[]> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const sales = await this.prisma.dailySales.findMany({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      orderBy: { date: 'desc' },
    });

    return sales.map((s) => ({
      id: s.id,
      date: s.date.toISOString().split('T')[0],
      totalSales: this.toDecimalString(s.totalSales),
      totalOrders: s.totalOrders,
      completedOrders: s.completedOrders,
      cancelledOrders: s.cancelledOrders,
      avgOrderValue: this.toDecimalString(s.avgOrderValue),
      cashSales: this.toDecimalString(s.cashSales),
      cardSales: this.toDecimalString(s.cardSales),
      mobileSales: this.toDecimalString(s.mobileSales),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async getBranchSales(userId: string, userRole: string): Promise<BranchSalesResponse[]> {
    this.assertReportsAccess(userRole);
    const branchFilter = {};

    const sales = await this.prisma.branchSales.findMany({
      where: branchFilter,
      orderBy: { totalSales: 'desc' },
    });

    return sales.map((s) => ({
      id: s.id,
      totalSales: this.toDecimalString(s.totalSales),
      totalOrders: s.totalOrders,
      completedOrders: s.completedOrders,
      cancelledOrders: s.cancelledOrders,
      avgOrderValue: this.toDecimalString(s.avgOrderValue),
      cashSales: this.toDecimalString(s.cashSales),
      cardSales: this.toDecimalString(s.cardSales),
      mobileSales: this.toDecimalString(s.mobileSales),
      lastOrderAt: s.lastOrderAt?.toISOString(),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async getSalesTrend(filter: ReportFilterDto, userId: string, userRole: string): Promise<SalesTrendResponse[]> {
    const dailySales = await this.getDailySales(filter, userId, userRole);
    return dailySales.map((s) => ({
      date: s.date,
      totalSales: s.totalSales,
      totalOrders: s.totalOrders,
      avgOrderValue: s.avgOrderValue,
    }));
  }

  // ============================================================================
  // Order Analytics
  // ============================================================================

  async getOrderStatistics(filter: ReportFilterDto, userId: string, userRole: string): Promise<OrderStatisticsResponse[]> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const stats = await this.prisma.orderStatistics.findMany({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      orderBy: { date: 'desc' },
    });

    return stats.map((s) => ({
      id: s.id,
      date: s.date.toISOString().split('T')[0],
      totalOrders: s.totalOrders,
      pendingOrders: s.pendingOrders,
      confirmedOrders: s.confirmedOrders,
      preparingOrders: s.preparingOrders,
      readyOrders: s.readyOrders,
      completedOrders: s.completedOrders,
      cancelledOrders: s.cancelledOrders,
      servedOrders: s.servedOrders,
      pickedUpOrders: s.pickedUpOrders,
      outForDeliveryOrders: s.outForDeliveryOrders,
      deliveredOrders: s.deliveredOrders,
      dineInOrders: s.dineInOrders,
      takeawayOrders: s.takeawayOrders,
      deliveryOrders: s.deliveryOrders,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  // ============================================================================
  // Menu Performance
  // ============================================================================

  async getMenuItemSales(filter: ReportFilterDto, userId: string, userRole: string): Promise<MenuItemSalesResponse[]> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const sales = await this.prisma.menuItemSales.findMany({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      orderBy: { revenue: 'desc' },
    });

    return sales.map((s) => ({
      id: s.id,
      foodId: s.foodId,
      foodName: s.foodName,
      categoryId: s.categoryId ?? undefined,
      categoryName: s.categoryName ?? undefined,
      date: s.date.toISOString().split('T')[0],
      quantitySold: s.quantitySold,
      revenue: this.toDecimalString(s.revenue),
      orderCount: s.orderCount,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async getTopSellingItems(
    filter: ReportFilterDto,
    userId: string,
    userRole: string,
    limit = 10,
  ): Promise<TopMenuItemResponse[]> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const items = await this.prisma.menuItemSales.groupBy({
      by: ['foodId', 'foodName', 'categoryName'],
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      _sum: {
        quantitySold: true,
        revenue: true,
        orderCount: true,
      },
      orderBy: { _sum: { revenue: 'desc' } },
      take: limit,
    });

    return items.map((item) => ({
      foodId: item.foodId,
      foodName: item.foodName,
      categoryName: item.categoryName ?? undefined,
      totalQuantitySold: item._sum.quantitySold || 0,
      totalRevenue: this.toDecimalString(item._sum.revenue || 0),
      totalOrderCount: item._sum.orderCount || 0,
    }));
  }

  async getLeastSellingItems(
    filter: ReportFilterDto,
    userId: string,
    userRole: string,
    limit = 10,
  ): Promise<TopMenuItemResponse[]> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const items = await this.prisma.menuItemSales.groupBy({
      by: ['foodId', 'foodName', 'categoryName'],
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      _sum: {
        quantitySold: true,
        revenue: true,
        orderCount: true,
      },
      orderBy: { _sum: { revenue: 'asc' } },
      take: limit,
    });

    return items.map((item) => ({
      foodId: item.foodId,
      foodName: item.foodName,
      categoryName: item.categoryName ?? undefined,
      totalQuantitySold: item._sum.quantitySold || 0,
      totalRevenue: this.toDecimalString(item._sum.revenue || 0),
      totalOrderCount: item._sum.orderCount || 0,
    }));
  }

  async getCategoryPerformance(
    filter: ReportFilterDto,
    userId: string,
    userRole: string,
  ): Promise<Array<{ categoryName: string; totalRevenue: string; totalQuantity: number; itemCount: number }>> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const categories = await this.prisma.menuItemSales.groupBy({
      by: ['categoryName'],
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
        categoryName: { not: null },
      },
      _sum: {
        quantitySold: true,
        revenue: true,
      },
      _count: {
        foodId: true,
      },
      orderBy: { _sum: { revenue: 'desc' } },
    });

    return categories.map((c) => ({
      categoryName: c.categoryName!,
      totalRevenue: this.toDecimalString(c._sum.revenue || 0),
      totalQuantity: c._sum.quantitySold || 0,
      itemCount: c._count.foodId,
    }));
  }

  // ============================================================================
  // Payment Analytics
  // ============================================================================

  async getPaymentStatistics(filter: ReportFilterDto, userId: string, userRole: string): Promise<PaymentStatisticsResponse[]> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const stats = await this.prisma.paymentStatistics.findMany({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      orderBy: { date: 'desc' },
    });

    return stats.map((s) => ({
      id: s.id,
      date: s.date.toISOString().split('T')[0],
      totalPayments: s.totalPayments,
      successfulPayments: s.successfulPayments,
      failedPayments: s.failedPayments,
      refundedPayments: s.refundedPayments,
      cashAmount: this.toDecimalString(s.cashAmount),
      cardAmount: this.toDecimalString(s.cardAmount),
      mobileAmount: this.toDecimalString(s.mobileAmount),
      refundAmount: this.toDecimalString(s.refundAmount),
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async getPaymentSummary(filter: ReportFilterDto, userId: string, userRole: string): Promise<{
    totalPayments: number;
    successfulPayments: number;
    failedPayments: number;
    refundedPayments: number;
    cashAmount: string;
    cardAmount: string;
    mobileAmount: string;
    refundAmount: string;
    successRate: number;
  }> {
    this.assertReportsAccess(userRole);
    const { start, end } = this.getDateRange(filter);

    const branchFilter = {};

    const stats = await this.prisma.paymentStatistics.aggregate({
      where: {
        ...branchFilter,
        date: { gte: start, lte: end },
      },
      _sum: {
        totalPayments: true,
        successfulPayments: true,
        failedPayments: true,
        refundedPayments: true,
        cashAmount: true,
        cardAmount: true,
        mobileAmount: true,
        refundAmount: true,
      },
    });

    const total = stats._sum.totalPayments || 0;
    const successful = stats._sum.successfulPayments || 0;
    const successRate = total > 0 ? (successful / total) * 100 : 0;

    return {
      totalPayments: total,
      successfulPayments: successful,
      failedPayments: stats._sum.failedPayments || 0,
      refundedPayments: stats._sum.refundedPayments || 0,
      cashAmount: this.toDecimalString(stats._sum.cashAmount || 0),
      cardAmount: this.toDecimalString(stats._sum.cardAmount || 0),
      mobileAmount: this.toDecimalString(stats._sum.mobileAmount || 0),
      refundAmount: this.toDecimalString(stats._sum.refundAmount || 0),
      successRate: Math.round(successRate * 100) / 100,
    };
  }

  // ============================================================================
  // Inventory Analytics
  // ============================================================================

  async getInventoryAlerts(filter: ReportFilterDto, userId: string, userRole: string, authorization?: string): Promise<InventoryAlertResponse[]> {
    this.assertReportsAccess(userRole);
    const lowStock = await this.fetchLowStock(authorization);
    const now = new Date().toISOString();
    return lowStock.map((item: any) => ({
      id: item.id,
      ingredientId: item.id,
      ingredientName: item.name,
      alertType: Number(item.stock ?? 0) <= 0 ? 'OUT' : 'LOW',
      currentStock: String(item.stock ?? 0),
      minimumStock: String(item.minimum ?? 0),
      occurredAt: now,
      isResolved: false,
      createdAt: now,
    }));
  }

  async getInventoryAlertSummary(filter: ReportFilterDto, userId: string, userRole: string, authorization?: string): Promise<{
    totalAlerts: number;
    lowStockAlerts: number;
    outOfStockAlerts: number;
    restoredAlerts: number;
    unresolvedAlerts: number;
    byBranch: Array<{ branchId: string; count: number }>;
  }> {
    this.assertReportsAccess(userRole);
    const lowStock = await this.fetchLowStock(authorization);
    const low = lowStock.filter((i: any) => Number(i.stock ?? 0) > 0).length;
    const out = lowStock.filter((i: any) => Number(i.stock ?? 0) <= 0).length;
    return {
      totalAlerts: lowStock.length,
      lowStockAlerts: low,
      outOfStockAlerts: out,
      restoredAlerts: 0,
      unresolvedAlerts: lowStock.length,
      byBranch: [],
    };
  }

  private todayStart(): Date {
    const now = new Date();
    const addisNow = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const today = new Date(addisNow);
    today.setUTCHours(0, 0, 0, 0);
    return today;
  }

  async getAdminDashboard(userId: string, userRole: string, authorization?: string): Promise<any> {
    this.assertReportsAccess(userRole);
    const today = this.todayStart();

    const [todaySales, todayOrders, todayPayments, lowStock] = await Promise.all([
      this.prisma.dailySales.aggregate({
        where: { date: today },
        _sum: { totalSales: true, totalOrders: true, completedOrders: true },
      }),
      this.prisma.orderStatistics.aggregate({
        where: { date: today },
        _sum: { totalOrders: true, pendingOrders: true, completedOrders: true },
      }),
      this.prisma.paymentStatistics.aggregate({
        where: { date: today },
        _sum: { successfulPayments: true, cashAmount: true, cardAmount: true, mobileAmount: true },
      }),
      this.fetchLowStock(authorization),
    ]);

    return {
      today: {
        sales: this.toDecimalString(todaySales._sum.totalSales || 0),
        orders: todayOrders._sum.totalOrders || 0,
        completedOrders: todayOrders._sum.completedOrders || 0,
        pendingOrders: todayOrders._sum.pendingOrders || 0,
        payments: todayPayments._sum.successfulPayments || 0,
        cashAmount: this.toDecimalString(todayPayments._sum.cashAmount || 0),
        cardAmount: this.toDecimalString(todayPayments._sum.cardAmount || 0),
        mobileAmount: this.toDecimalString(todayPayments._sum.mobileAmount || 0),
      },
      activeInventoryAlerts: lowStock.length,
      branchCount: 1,
    };
  }

  async getStaffDashboard(userId: string, userRole: string, authorization?: string): Promise<any> {
    this.assertReportsAccess(userRole);
    const today = this.todayStart();

    const [todaySales, todayOrders, lowStock] = await Promise.all([
      this.prisma.dailySales.aggregate({
        where: { date: today },
        _sum: { totalSales: true, totalOrders: true, completedOrders: true },
      }),
      this.prisma.orderStatistics.aggregate({
        where: { date: today },
        _sum: { totalOrders: true, pendingOrders: true, preparingOrders: true, readyOrders: true },
      }),
      this.fetchLowStock(authorization),
    ]);

    return {
      today: {
        sales: this.toDecimalString(todaySales._sum.totalSales || 0),
        orders: todayOrders._sum.totalOrders || 0,
        completedOrders: todaySales._sum.completedOrders || 0,
        pendingOrders: todayOrders._sum.pendingOrders || 0,
        preparingOrders: todayOrders._sum.preparingOrders || 0,
        readyOrders: todayOrders._sum.readyOrders || 0,
      },
      activeInventoryAlerts: lowStock.length,
    };
  }
}
