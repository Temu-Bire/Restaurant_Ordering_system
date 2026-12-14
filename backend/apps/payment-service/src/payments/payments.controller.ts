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
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser } from '@app/common/auth/current-user.decorator.js';
import { Public } from '@app/common/auth/public.decorator.js';
import { Roles } from '@app/common/auth/roles.decorator.js';
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import { RefundPaymentDto } from './dto/refund-payment.dto.js';
import { InitiatePaymentDto } from './dto/initiate-payment.dto.js';
import { PaymentsService, VerifyPaymentResult } from './payments.service.js';
import { PaymentResponse, PaymentListResponse } from './dto/payment-response.dto.js';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Roles(Role.WAITER, Role.ADMIN)
  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED'] })
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @CurrentUser() user?: JwtPayload,
  ): Promise<PaymentListResponse> {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.payments.findAll(
      Number.isNaN(pageNum) ? 1 : Math.max(1, pageNum),
      Number.isNaN(limitNum) ? 20 : Math.min(100, Math.max(1, limitNum)),
      status as any,
    );
  }

  @Roles(Role.WAITER)
  @Post()
  async record(
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<PaymentResponse> {
    return this.payments.record(dto, user.sub);
  }

  @Post(':id/verify')
  async verify(
    @Param('id') id: string,
    @Body() dto: VerifyPaymentDto,
    @CurrentUser() user?: JwtPayload,
  ): Promise<VerifyPaymentResult> {
    // Authenticated, server-verified: the outcome is resolved with the
    // provider (or the explicit sandbox), never trusted from the request body.
    return this.payments.verify(id, dto, false, user);
  }

  @Get('verify/:txRef')
  async verifyByTxRef(
    @Param('txRef') txRef: string,
    @CurrentUser() user?: JwtPayload,
  ): Promise<VerifyPaymentResult> {
    return this.payments.verify(txRef, { transactionRef: txRef }, false, user);
  }

  @Roles(Role.ADMIN)
  @Post(':id/refund')
  async refund(
    @Param('id') id: string,
    @Body() dto: RefundPaymentDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<PaymentResponse> {
    return this.payments.createRefund(id, dto.reason ?? 'Refund requested by admin', user.sub);
  }

  @Post('order/:orderId/initiate')
  async initiate(
    @Param('orderId') orderId: string,
    @Body() dto: InitiatePaymentDto,
    @CurrentUser() user?: JwtPayload,
  ): Promise<PaymentResponse> {
    return this.payments.initiate(orderId, dto, user?.sub, user?.globalRole);
  }

  @Public()
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('webhook/chapa')
  async handleChapaWebhook(
    @Body() body: any,
    @Req() req: any,
    @Headers('x-chapa-signature') xSignature?: string,
    @Headers('chapa-signature') chapaSignature?: string,
  ): Promise<{ status: string; processed: boolean }> {
    const signature = xSignature || chapaSignature;
    return this.payments.handleWebhook(body, signature, req?.rawBody);
  }
}
