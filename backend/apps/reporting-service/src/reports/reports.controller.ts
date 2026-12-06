import {
  Controller,
  Get,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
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
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<SalesOverviewResponse> {
    return this.reportsService.getSalesOverview(filter, userId, userRole);
  }

  @Get('dashboard/admin')
  @ApiOperation({ summary: 'Get admin dashboard data' })
  @ApiResponse({ status: 200, description: 'Admin dashboard data' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getAdminDashboard(
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<any> {
    return this.reportsService.getAdminDashboard(userId, userRole);
  }

  @Get('dashboard/staff')
  @ApiOperation({ summary: 'Get staff dashboard data for a branch' })
  @ApiResponse({ status: 200, description: 'Staff dashboard data' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions or branch access denied' })
  async getStaffDashboard(
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
    @Query('branchId') branchId: string,
  ): Promise<any> {
    return this.reportsService.getStaffDashboard(userId, userRole, branchId);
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
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<DailySalesResponse[]> {
    return this.reportsService.getDailySales(filter, userId, userRole);
  }

  @Get('sales/branch')
  @ApiOperation({ summary: 'Get branch sales summary' })
  @ApiResponse({ status: 200, type: [BranchSalesResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getBranchSales(
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
    @Query('branchId') branchId?: string,
  ): Promise<BranchSalesResponse[]> {
    return this.reportsService.getBranchSales(userId, userRole, branchId);
  }

  @Get('sales/trend')
  @ApiOperation({ summary: 'Get sales trend over time' })
  @ApiResponse({ status: 200, type: [SalesTrendResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getSalesTrend(
    @Query() filter: ReportFilterDto,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<SalesTrendResponse[]> {
    return this.reportsService.getSalesTrend(filter, userId, userRole);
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
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<OrderStatisticsResponse[]> {
    return this.reportsService.getOrderStatistics(filter, userId, userRole);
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
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<MenuItemSalesResponse[]> {
    return this.reportsService.getMenuItemSales(filter, userId, userRole);
  }

  @Get('menu/top')
  @ApiOperation({ summary: 'Get top selling menu items' })
  @ApiResponse({ status: 200, type: [TopMenuItemResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getTopSellingItems(
    @Query() filter: ReportFilterDto,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
    @Query('limit') limit?: number,
  ): Promise<TopMenuItemResponse[]> {
    return this.reportsService.getTopSellingItems(filter, userId, userRole, limit || 10);
  }

  @Get('menu/least')
  @ApiOperation({ summary: 'Get least selling menu items' })
  @ApiResponse({ status: 200, type: [TopMenuItemResponse] })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getLeastSellingItems(
    @Query() filter: ReportFilterDto,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
    @Query('limit') limit?: number,
  ): Promise<TopMenuItemResponse[]> {
    return this.reportsService.getLeastSellingItems(filter, userId, userRole, limit || 10);
  }

  @Get('menu/categories')
  @ApiOperation({ summary: 'Get category performance' })
  @ApiResponse({ status: 200, description: 'Category performance data' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getCategoryPerformance(
    @Query() filter: ReportFilterDto,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<Array<{ categoryName: string; totalRevenue: string; totalQuantity: number; itemCount: number }>> {
    return this.reportsService.getCategoryPerformance(filter, userId, userRole);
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
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<PaymentStatisticsResponse[]> {
    return this.reportsService.getPaymentStatistics(filter, userId, userRole);
  }

  @Get('payments/summary')
  @ApiOperation({ summary: 'Get payment summary with success rate' })
  @ApiResponse({ status: 200, description: 'Payment summary' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getPaymentSummary(
    @Query() filter: ReportFilterDto,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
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
    return this.reportsService.getPaymentSummary(filter, userId, userRole);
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
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<InventoryAlertResponse[]> {
    return this.reportsService.getInventoryAlerts(filter, userId, userRole);
  }

  @Get('inventory/alerts/summary')
  @ApiOperation({ summary: 'Get inventory alert summary' })
  @ApiResponse({ status: 200, description: 'Inventory alert summary' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async getInventoryAlertSummary(
    @Query() filter: ReportFilterDto,
    @Query('userId') userId: string,
    @Query('userRole') userRole: string,
  ): Promise<{
    totalAlerts: number;
    lowStockAlerts: number;
    outOfStockAlerts: number;
    restoredAlerts: number;
    unresolvedAlerts: number;
    byBranch: Array<{ branchId: string; count: number }>;
  }> {
    return this.reportsService.getInventoryAlertSummary(filter, userId, userRole);
  }
}