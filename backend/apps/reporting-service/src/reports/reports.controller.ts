import {
  Controller,
  Get,
  Headers,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { ReportsService } from './reports.service.js';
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

function parseLimit(raw: string | number | undefined, fallback = 10): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(Math.floor(value), 100);
}

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // ============================================================================
  // Overview
  // ============================================================================

  @Get('overview')
  @ApiOperation({ summary: 'Get sales overview with growth comparison' })
  @ApiResponse({ status: 200, type: SalesOverviewResponse })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getSalesOverview(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<SalesOverviewResponse> {
    return this.reportsService.getSalesOverview(filter, user.sub, user.globalRole);
  }

  @Get('dashboard/admin')
  @ApiOperation({ summary: 'Get admin dashboard data' })
  @ApiResponse({ status: 200, description: 'Admin dashboard data' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getAdminDashboard(
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
    @Query('period') period?: string,
  ): Promise<any> {
    return this.reportsService.getAdminDashboard(user.sub, user.globalRole, authorization, period ?? 'weekly');
  }

  @Get('dashboard/staff')
  @ApiOperation({ summary: 'Get staff dashboard data' })
  @ApiResponse({ status: 200, description: 'Staff dashboard data' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getStaffDashboard(
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ): Promise<any> {
    return this.reportsService.getStaffDashboard(user.sub, user.globalRole, authorization);
  }

  // ============================================================================
  // Sales Analytics
  // ============================================================================

  @Get('sales/daily')
  @ApiOperation({ summary: 'Get daily sales breakdown' })
  @ApiResponse({ status: 200, type: [DailySalesResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getDailySales(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<DailySalesResponse[]> {
    return this.reportsService.getDailySales(filter, user.sub, user.globalRole);
  }

  @Get('sales/branch')
  @ApiOperation({ summary: 'Get branch sales summary' })
  @ApiResponse({ status: 200, type: [BranchSalesResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getBranchSales(
    @CurrentUser() user: JwtPayload,
  ): Promise<BranchSalesResponse[]> {
    return this.reportsService.getBranchSales(user.sub, user.globalRole);
  }

  @Get('sales/trend')
  @ApiOperation({ summary: 'Get sales trend over time' })
  @ApiResponse({ status: 200, type: [SalesTrendResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getSalesTrend(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<SalesTrendResponse[]> {
    return this.reportsService.getSalesTrend(filter, user.sub, user.globalRole);
  }

  // ============================================================================
  // Order Analytics
  // ============================================================================

  @Get('orders/statistics')
  @ApiOperation({ summary: 'Get order statistics by date' })
  @ApiResponse({ status: 200, type: [OrderStatisticsResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getOrderStatistics(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<OrderStatisticsResponse[]> {
    return this.reportsService.getOrderStatistics(filter, user.sub, user.globalRole);
  }

  // ============================================================================
  // Menu Performance
  // ============================================================================

  @Get('menu/sales')
  @ApiOperation({ summary: 'Get menu item sales data' })
  @ApiResponse({ status: 200, type: [MenuItemSalesResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getMenuItemSales(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<MenuItemSalesResponse[]> {
    return this.reportsService.getMenuItemSales(filter, user.sub, user.globalRole);
  }

  @Get('menu/top')
  @ApiOperation({ summary: 'Get top selling menu items' })
  @ApiResponse({ status: 200, type: [TopMenuItemResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getTopSellingItems(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit?: string,
  ): Promise<TopMenuItemResponse[]> {
    return this.reportsService.getTopSellingItems(filter, user.sub, user.globalRole, parseLimit(limit));
  }

  @Get('menu/least')
  @ApiOperation({ summary: 'Get least selling menu items' })
  @ApiResponse({ status: 200, type: [TopMenuItemResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getLeastSellingItems(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit?: string,
  ): Promise<TopMenuItemResponse[]> {
    return this.reportsService.getLeastSellingItems(filter, user.sub, user.globalRole, parseLimit(limit));
  }

  @Get('menu/categories')
  @ApiOperation({ summary: 'Get category performance' })
  @ApiResponse({ status: 200, description: 'Category performance data' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getCategoryPerformance(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<Array<{ categoryName: string; totalRevenue: string; totalQuantity: number; itemCount: number }>> {
    return this.reportsService.getCategoryPerformance(filter, user.sub, user.globalRole);
  }

  // ============================================================================
  // Payment Analytics
  // ============================================================================

  @Get('payments/statistics')
  @ApiOperation({ summary: 'Get payment statistics by date' })
  @ApiResponse({ status: 200, type: [PaymentStatisticsResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getPaymentStatistics(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<PaymentStatisticsResponse[]> {
    return this.reportsService.getPaymentStatistics(filter, user.sub, user.globalRole);
  }

  @Get('payments/summary')
  @ApiOperation({ summary: 'Get payment summary with success rate' })
  @ApiResponse({ status: 200, description: 'Payment summary' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getPaymentSummary(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<{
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
    return this.reportsService.getPaymentSummary(filter, user.sub, user.globalRole);
  }

  // ============================================================================
  // Inventory Analytics
  // ============================================================================

  @Get('inventory/alerts')
  @ApiOperation({ summary: 'Get inventory alert history' })
  @ApiResponse({ status: 200, type: [InventoryAlertResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getInventoryAlerts(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ): Promise<InventoryAlertResponse[]> {
    return this.reportsService.getInventoryAlerts(filter, user.sub, user.globalRole, authorization);
  }

  @Get('inventory/alerts/summary')
  @ApiOperation({ summary: 'Get inventory alert summary' })
  @ApiResponse({ status: 200, description: 'Inventory alert summary' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getInventoryAlertSummary(
    @Query() filter: ReportFilterDto,
    @CurrentUser() user: JwtPayload,
    @Headers('authorization') authorization?: string,
  ): Promise<{
    totalAlerts: number;
    lowStockAlerts: number;
    outOfStockAlerts: number;
    restoredAlerts: number;
    unresolvedAlerts: number;
    byBranch: Array<{ count: number }>;
  }> {
    return this.reportsService.getInventoryAlertSummary(filter, user.sub, user.globalRole, authorization);
  }
}