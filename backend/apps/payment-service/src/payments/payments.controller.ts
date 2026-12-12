import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { VerifyPaymentDto, PaymentVerificationOutcome } from './dto/verify-payment.dto.js';
import { InitiatePaymentDto } from './dto/initiate-payment.dto.js';
import { PaymentsService, VerifyPaymentResult } from './payments.service.js';
import { PaymentResponse, PaymentListResponse } from './dto/payment-response.dto.js';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Roles(Role.CASHIER, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'branchId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED'] })
  async findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: JwtPayload,
  ): Promise<PaymentListResponse> {
    // Branch authorization is handled by the caller
    return this.payments.findAll(page, limit, branchId, status as any);
  }

  @Roles(Role.CASHIER, Role.BRANCH_MANAGER, Role.SUPER_ADMIN, Role.HQ_MANAGER)
  @Post()
  async record(
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<PaymentResponse> {
    if (!branchId) {
      throw new BadRequestException('Branch ID header (x-branch-id) is required');
    }
    return this.payments.record(dto, user.sub, branchId);
  }

  @Public()
  @Post(':id/verify')
  async verify(
    @Param('id') id: string,
    @Body() dto: VerifyPaymentDto,
  ): Promise<VerifyPaymentResult> {
    return this.payments.verify(id, dto);
  }

  @Public()
  @Get('verify/:txRef')
  async verifyByTxRef(@Param('txRef') txRef: string): Promise<VerifyPaymentResult> {
    return this.payments.verify(txRef, {
      outcome: PaymentVerificationOutcome.SUCCESS,
      transactionRef: txRef,
    });
  }

  @Post('order/:orderId/initiate')
  async initiate(
    @Param('orderId') orderId: string,
    @Body() dto: InitiatePaymentDto,
    @CurrentUser() user?: JwtPayload,
    @Headers('x-branch-id') branchId?: string,
  ): Promise<PaymentResponse> {
    return this.payments.initiate(orderId, dto, user?.sub, user?.globalRole, branchId);
  }

  @Public()
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('webhook/chapa')
  async handleChapaWebhook(
    @Body() body: any,
    @Headers('x-chapa-signature') xSignature?: string,
    @Headers('chapa-signature') chapaSignature?: string,
  ): Promise<{ status: string; processed: boolean }> {
    const signature = xSignature || chapaSignature;
    return this.payments.handleWebhook(body, signature);
  }
}