import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsUUID,
  IsDateString,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderType, PaymentMethod } from '@prisma/client-reporting';

export class ReportFilterDto {
  @ApiPropertyOptional({ description: 'Start date (inclusive)', example: '2024-01-01' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'End date (inclusive)', example: '2024-12-31' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Branch ID filter' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'Order type filter', enum: OrderType })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({ description: 'Payment method filter', enum: PaymentMethod })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;
}

export class SalesOverviewResponse {
  @ApiProperty({ description: 'Total sales amount', example: '12345.67' })
  totalSales: string;

  @ApiProperty({ description: 'Total orders count', example: 150 })
  totalOrders: number;

  @ApiProperty({ description: 'Completed orders count', example: 140 })
  completedOrders: number;

  @ApiProperty({ description: 'Cancelled orders count', example: 10 })
  cancelledOrders: number;

  @ApiProperty({ description: 'Average order value', example: '82.30' })
  avgOrderValue: string;

  @ApiProperty({ description: 'Total payment amounts', example: '12000.00' })
  totalPayments: string;

  @ApiProperty({ description: 'Sales comparison with previous period (%)', example: 12.5 })
  salesGrowthPercent: number;

  @ApiProperty({ description: 'Period description', example: 'Last 30 days' })
  period: string;
}

export class DailySalesResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  date: string;

  @ApiProperty()
  totalSales: string;

  @ApiProperty()
  totalOrders: number;

  @ApiProperty()
  completedOrders: number;

  @ApiProperty()
  cancelledOrders: number;

  @ApiProperty()
  avgOrderValue: string;

  @ApiProperty()
  cashSales: string;

  @ApiProperty()
  cardSales: string;

  @ApiProperty()
  mobileSales: string;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class BranchSalesResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  totalSales: string;

  @ApiProperty()
  totalOrders: number;

  @ApiProperty()
  completedOrders: number;

  @ApiProperty()
  cancelledOrders: number;

  @ApiProperty()
  avgOrderValue: string;

  @ApiProperty()
  cashSales: string;

  @ApiProperty()
  cardSales: string;

  @ApiProperty()
  mobileSales: string;

  @ApiPropertyOptional()
  lastOrderAt?: string;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class OrderStatisticsResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  date: string;

  @ApiProperty()
  totalOrders: number;

  @ApiProperty()
  pendingOrders: number;

  @ApiProperty()
  confirmedOrders: number;

  @ApiProperty()
  preparingOrders: number;

  @ApiProperty()
  readyOrders: number;

  @ApiProperty()
  completedOrders: number;

  @ApiProperty()
  cancelledOrders: number;

  @ApiProperty()
  servedOrders: number;

  @ApiProperty()
  pickedUpOrders: number;

  @ApiProperty()
  outForDeliveryOrders: number;

  @ApiProperty()
  deliveredOrders: number;

  @ApiProperty()
  dineInOrders: number;

  @ApiProperty()
  takeawayOrders: number;

  @ApiProperty()
  deliveryOrders: number;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class MenuItemSalesResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  foodId: string;

  @ApiProperty()
  foodName: string;

  @ApiPropertyOptional()
  categoryId?: string;

  @ApiPropertyOptional()
  categoryName?: string;

  @ApiProperty()
  date: string;

  @ApiProperty()
  quantitySold: number;

  @ApiProperty()
  revenue: string;

  @ApiProperty()
  orderCount: number;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class PaymentStatisticsResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  date: string;

  @ApiProperty()
  totalPayments: number;

  @ApiProperty()
  successfulPayments: number;

  @ApiProperty()
  failedPayments: number;

  @ApiProperty()
  refundedPayments: number;

  @ApiProperty()
  cashAmount: string;

  @ApiProperty()
  cardAmount: string;

  @ApiProperty()
  mobileAmount: string;

  @ApiProperty()
  refundAmount: string;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class InventoryAlertResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  ingredientId: string;

  @ApiProperty()
  ingredientName: string;

  @ApiProperty()
  alertType: string;

  @ApiProperty()
  currentStock: string;

  @ApiProperty()
  minimumStock: string;

  @ApiProperty()
  occurredAt: string;

  @ApiPropertyOptional()
  resolvedAt?: string;

  @ApiProperty()
  isResolved: boolean;

  @ApiProperty()
  createdAt: string;
}

export class TopMenuItemResponse {
  @ApiProperty()
  foodId: string;

  @ApiProperty()
  foodName: string;

  @ApiPropertyOptional()
  categoryName?: string;

  @ApiProperty()
  totalQuantitySold: number;

  @ApiProperty()
  totalRevenue: string;

  @ApiProperty()
  totalOrderCount: number;
}

export class SalesTrendResponse {
  @ApiProperty()
  date: string;

  @ApiProperty()
  totalSales: string;

  @ApiProperty()
  totalOrders: number;

  @ApiProperty()
  avgOrderValue: string;
}