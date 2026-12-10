import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  Inject,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PaymentStatus,
  PaymentMethod,
  Prisma,
} from '@prisma/client-payment';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { OUTBOX_STORAGE, type OutboxStorage } from '@app/messaging/outbox-storage.js';
import { EVENT_NAMES, DomainEvent } from '@app/contracts/events.js';
import { RecordPaymentDto } from './dto/record-payment.dto.js';
import { VerifyPaymentDto, PaymentVerificationOutcome } from './dto/verify-payment.dto.js';
import { InitiatePaymentDto } from './dto/initiate-payment.dto.js';
import { PaymentResponse } from './dto/payment-response.dto.js';
import { ReceiptService } from '../services/receipt.service.js';
import { ChapaGateway, InitializePaymentParams } from '../gateways/chapa.gateway.js';

export interface VerifyPaymentResult {
  success: boolean;
  outcome: PaymentVerificationOutcome;
  payment: PaymentResponse;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(OUTBOX_STORAGE) private readonly outboxStorage: OutboxStorage,
    private readonly transactionalOutbox: TransactionalOutbox,
    private readonly receiptService: ReceiptService,
    private readonly config: ConfigService,
    @Optional() private readonly chapa?: ChapaGateway,
  ) {}

  private toPaymentResponse(payment: any): PaymentResponse {
    return {
      id: payment.id,
      receipt: payment.receipt ?? undefined,
      orderId: payment.orderId,
      customerId: payment.customerId ?? undefined,
      amount: payment.amount.toNumber(),
      currency: payment.currency ?? 'ETB',
      method: payment.method,
      status: payment.status,
      paid: payment.paid,
      provider: payment.provider ?? undefined,
      transactionId: payment.transactionId ?? undefined,
      txRef: payment.txRef ?? undefined,
      checkoutUrl: payment.checkoutUrl ?? undefined,
      verifiedAt: payment.verifiedAt?.toISOString(),
      createdAt: payment.createdAt.toISOString(),
      updatedAt: payment.updatedAt.toISOString(),
    };
  }

  async findAll(
    page = 1,
    limit = 20,
    branchId?: string,
    status?: PaymentStatus,
  ): Promise<{ data: PaymentResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (branchId) where.branchId = branchId;
    if (status) where.status = status;

    const [payments, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data: payments.map(this.toPaymentResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({ where: { id } });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async findByOrderId(orderId: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({ where: { orderId } });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async findByTxRef(txRef: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({ where: { txRef } });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async findByReceipt(receipt: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({ where: { receipt } });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async record(dto: RecordPaymentDto, recordedById: string, branchId: string): Promise<PaymentResponse> {
    // Validate against local order snapshot
    const orderSnapshot = await this.prisma.orderSnapshot.findUnique({
      where: { orderId: dto.orderId },
    });

    if (!orderSnapshot) {
      throw new NotFoundException('Order not found (no local snapshot)');
    }

    if (orderSnapshot.method !== dto.method) {
      throw new BadRequestException('Payment method mismatch with order');
    }

    const amount = new Prisma.Decimal(dto.amount).toDecimalPlaces(2);
    const expectedAmount = orderSnapshot.amount.toNumber();

    if (Math.abs(amount.toNumber() - expectedAmount) > 0.01) {
      throw new BadRequestException('Payment amount does not match order total');
    }

    const receipt = dto.paid ? await this.receiptService.nextReceipt() : null;

    try {
      const payment = await this.prisma.payment.upsert({
        where: { orderId: dto.orderId },
        update: {
          customerId: orderSnapshot.customerId,
          amount,
          currency: orderSnapshot.currency,
          method: dto.method as PaymentMethod,
          paid: dto.paid,
          status: dto.paid ? PaymentStatus.PAID : PaymentStatus.PENDING,
          receipt,
          recordedById,
          branchId,
        },
        create: {
          orderId: dto.orderId,
          customerId: orderSnapshot.customerId,
          amount,
          currency: orderSnapshot.currency,
          method: dto.method as PaymentMethod,
          paid: dto.paid,
          status: dto.paid ? PaymentStatus.PAID : PaymentStatus.PENDING,
          receipt,
          recordedById,
          branchId,
        },
      });

      // If paid, publish payment.succeeded event
      if (dto.paid) {
        await this.publishPaymentSucceeded(payment, orderSnapshot, payment.txRef ?? payment.id);
      }

      return this.toPaymentResponse(payment);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('Could not generate a unique receipt. Try again.');
      }
      throw error;
    }
  }

  async initiate(
    orderId: string,
    dto: InitiatePaymentDto,
    actorId?: string,
    actorRole?: string,
    branchId?: string,
  ): Promise<PaymentResponse> {
    // Get order data from local snapshot (created by payment.requested event consumer)
    const orderSnapshot = await this.prisma.orderSnapshot.findUnique({
      where: { orderId },
    });

    if (!orderSnapshot) {
      throw new NotFoundException('Order not found (no local snapshot). Payment must be requested via Order Service first.');
    }

    if (actorRole === 'CUSTOMER' && actorId && orderSnapshot.customerId !== actorId) {
      throw new BadRequestException('You can only initiate payment for your own orders');
    }

    const existingPayment = await this.prisma.payment.findUnique({ where: { orderId } });
    if (existingPayment?.status === PaymentStatus.PAID) {
      throw new BadRequestException('Order has already been paid');
    }

    const txRef = `ARIF-${orderSnapshot.orderNumber}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const normalizedProvider = 'Chapa';

    let checkoutUrl: string | undefined = undefined;

    if (this.chapa && (dto.provider === 'Chapa' || !dto.provider)) {
      const appUrl = this.config.get<string>('appUrl') || 'http://localhost:3000';
      const frontendUrl = this.config.get<string>('frontendUrl') || 'http://localhost:5173';

      // For Chapa, we need customer email/phone - use from snapshot or defaults
      const customerEmail = 'customer@ariffood.com'; // Would need to be in snapshot or fetched
      const customerPhone = undefined; // Would need to be in snapshot
      const firstName = orderSnapshot.customerName?.split(' ')[0] || 'Customer';
      const lastName = orderSnapshot.customerName?.split(' ').slice(1).join(' ') || 'Guest';

      const chapaInit = await this.chapa.initialize({
        amount: orderSnapshot.amount.toNumber(),
        currency: orderSnapshot.currency,
        email: customerEmail,
        firstName,
        lastName,
        phoneNumber: customerPhone,
        txRef,
        callbackUrl: `${appUrl}/api/payments/webhook/chapa`,
        returnUrl: `${frontendUrl}/customer/orders/${orderId}/track?tx_ref=${txRef}`,
        customization: {
          title: 'Arif Food Order Checkout',
          description: `Payment for Order #${orderSnapshot.orderNumber}`,
        },
      } as InitializePaymentParams);

      checkoutUrl = chapaInit.checkoutUrl;
    }

    const payment = await this.prisma.payment.upsert({
      where: { orderId },
      create: {
        orderId,
        customerId: orderSnapshot.customerId,
        amount: orderSnapshot.amount,
        currency: orderSnapshot.currency,
        method: PaymentMethod.MOBILE,
        status: PaymentStatus.PENDING,
        provider: normalizedProvider,
        transactionId: txRef,
        txRef,
        checkoutUrl,
        paid: false,
        branchId: branchId ?? orderSnapshot.branchId,
      },
      update: {
        customerId: orderSnapshot.customerId,
        amount: orderSnapshot.amount,
        currency: orderSnapshot.currency,
        provider: normalizedProvider,
        transactionId: txRef,
        txRef,
        checkoutUrl,
        status: PaymentStatus.PENDING,
        paid: false,
        branchId: branchId ?? orderSnapshot.branchId,
      },
    });

    // Publish payment.initiated event
    await this.publishPaymentInitiated(payment, orderSnapshot, actorId ?? 'system');

    return this.toPaymentResponse(payment);
  }

  async verify(
    paymentIdOrOrderId: string,
    dto: VerifyPaymentDto,
  ): Promise<VerifyPaymentResult> {
    const payment = await this.prisma.payment.findFirst({
      where: {
        OR: [
          { id: paymentIdOrOrderId },
          { orderId: paymentIdOrOrderId },
          { txRef: paymentIdOrOrderId },
        ],
      },
      include: { orderSnapshot: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment record not found');
    }

    const orderSnapshot = payment.orderSnapshot;
    if (!orderSnapshot) {
      throw new NotFoundException('Order snapshot not found for payment');
    }

    let outcome = dto.outcome;

    // Server-side verification with Chapa API if provider is Chapa
    const txRef = dto.transactionRef || payment.txRef;
    if (
      this.chapa &&
      payment.provider?.toLowerCase() === 'chapa' &&
      txRef &&
      payment.status !== PaymentStatus.PAID
    ) {
      try {
        const chapaRes = await this.chapa.verify(txRef);
        if (chapaRes.data) {
          if (chapaRes.data.currency && chapaRes.data.currency.toUpperCase() !== 'ETB') {
            this.logger.warn(`Currency mismatch: expected ETB, received ${chapaRes.data.currency}`);
            throw new BadRequestException('Invalid payment currency');
          }

          if (chapaRes.data.amount) {
            const paidAmount = Number(chapaRes.data.amount);
            const expectedAmount = payment.amount.toNumber();
            if (paidAmount > 0 && Math.abs(paidAmount - expectedAmount) > 0.01) {
              this.logger.warn(
                `Amount mismatch for ${txRef}: expected ${expectedAmount}, received ${paidAmount}`,
              );
              throw new BadRequestException('Payment amount does not match order total');
            }
          }

          if (chapaRes.status === 'success' && chapaRes.data.status?.toLowerCase() === 'success') {
            outcome = PaymentVerificationOutcome.SUCCESS;
          } else if (chapaRes.data.status?.toLowerCase() === 'failed') {
            outcome = PaymentVerificationOutcome.FAILED;
          }
        }
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        if (this.chapa.getEnvironment() === 'TEST') {
          this.logger.log(`Chapa TEST environment: proceeding with outcome ${outcome}`);
        } else {
          this.logger.error(`Chapa gateway check returned error in LIVE mode: ${String(err)}`);
          throw new BadRequestException('Payment gateway verification failed');
        }
      }
    }

    const isSuccess = outcome === PaymentVerificationOutcome.SUCCESS;

    // Idempotency & Terminal State Validation
    if (payment.status === PaymentStatus.PAID) {
      if (isSuccess) {
        return {
          success: true,
          outcome,
          payment: this.toPaymentResponse(payment),
        };
      }

      throw new BadRequestException(
        'Payment has already been marked as PAID and cannot be changed to FAILED or EXPIRED.',
      );
    }

    // Duplicate non-success outcome idempotency
    if (
      (payment.status === PaymentStatus.FAILED && outcome === PaymentVerificationOutcome.FAILED) ||
      (payment.status === PaymentStatus.EXPIRED && outcome === PaymentVerificationOutcome.EXPIRED)
    ) {
      return {
        success: false,
        outcome,
        payment: this.toPaymentResponse(payment),
      };
    }

    let receipt = payment.receipt;
    let targetPaymentStatus: PaymentStatus;

    if (isSuccess) {
      if (!receipt) {
        receipt = await this.receiptService.nextReceipt();
      }
      targetPaymentStatus = PaymentStatus.PAID;
    } else {
      targetPaymentStatus =
        outcome === PaymentVerificationOutcome.EXPIRED
          ? PaymentStatus.EXPIRED
          : PaymentStatus.FAILED;
    }

    const updatedPayment = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: targetPaymentStatus,
          paid: isSuccess,
          receipt,
          transactionId: dto.transactionRef || payment.transactionId,
          txRef: dto.transactionRef || payment.txRef,
          verifiedAt: isSuccess ? new Date() : null,
        },
      });

      return updated;
    });

    // Publish payment result event
    if (isSuccess) {
      await this.publishPaymentSucceeded(updatedPayment, orderSnapshot, payment.txRef ?? payment.id);
    } else {
      await this.publishPaymentFailed(updatedPayment, orderSnapshot, outcome, payment.txRef ?? payment.id);
    }

    return {
      success: isSuccess,
      outcome,
      payment: this.toPaymentResponse(updatedPayment),
    };
  }

  async handleWebhook(payload: any, signature?: string): Promise<{ status: string; processed: boolean }> {
    const txRef = payload?.tx_ref || payload?.data?.tx_ref;
    if (!txRef) {
      throw new BadRequestException('Webhook payload missing tx_ref');
    }

    if (signature && this.chapa) {
      const isValid = this.chapa.verifyWebhookSignature(signature, payload);
      if (!isValid) {
        this.logger.warn(`Invalid Chapa webhook signature for txRef: ${txRef}`);
        throw new BadRequestException('Invalid webhook signature');
      }
    }

    const status = (payload?.status || payload?.data?.status || '').toLowerCase();
    const outcome =
      status === 'success'
        ? PaymentVerificationOutcome.SUCCESS
        : PaymentVerificationOutcome.FAILED;

    const result = await this.verify(txRef, {
      outcome,
      transactionRef: txRef,
    });

    return {
      status: 'ok',
      processed: result.success,
    };
  }

  async createRefund(
    paymentId: string,
    reason: string,
    processedById: string,
  ): Promise<PaymentResponse> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { orderSnapshot: true },
    });

    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== PaymentStatus.PAID) {
      throw new BadRequestException('Can only refund paid payments');
    }

    const orderSnapshot = payment.orderSnapshot;
    if (!orderSnapshot) {
      throw new NotFoundException('Order snapshot not found for payment');
    }

    const refund = await this.prisma.refund.create({
      data: {
        paymentId: payment.id,
        orderId: payment.orderId,
        customerId: payment.customerId,
        amount: payment.amount,
        currency: payment.currency,
        reason,
        processedById,
        status: 'PROCESSED',
        processedAt: new Date(),
      },
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.REFUNDED,
        paid: false,
      },
    });

    // Publish payment.refunded event
    await this.publishPaymentRefunded(payment, orderSnapshot, reason);

    return this.toPaymentResponse(payment);
  }

  // Method called by event consumer to store order snapshot
  async storeOrderSnapshot(data: {
    orderId: string;
    orderNumber: number;
    customerId?: string;
    customerName?: string;
    amount: number | string;
    currency: string;
    method: string;
    branchId: string;
  }): Promise<void> {
    await this.prisma.orderSnapshot.upsert({
      where: { orderId: data.orderId },
      create: {
        orderId: data.orderId,
        orderNumber: data.orderNumber,
        customerId: data.customerId,
        customerName: data.customerName,
        amount: new Prisma.Decimal(data.amount),
        currency: data.currency,
        method: data.method,
        branchId: data.branchId,
      },
      update: {
        orderNumber: data.orderNumber,
        customerId: data.customerId,
        customerName: data.customerName,
        amount: new Prisma.Decimal(data.amount),
        currency: data.currency,
        method: data.method,
        branchId: data.branchId,
      },
    });
  }

  private async publishPaymentInitiated(payment: any, orderSnapshot: any, correlationId: string): Promise<void> {
    const event: DomainEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: EVENT_NAMES.PAYMENT_REQUESTED,
      version: 1,
      data: {
        paymentId: payment.id,
        orderId: orderSnapshot.orderId,
        orderNumber: orderSnapshot.orderNumber,
        customerId: orderSnapshot.customerId ?? '',
        customerName: orderSnapshot.customerName ?? '',
        amount: payment.amount.toString(),
        currency: payment.currency,
        method: payment.method,
        branchId: payment.branchId ?? orderSnapshot.branchId,
        requestedAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId: payment.branchId ?? orderSnapshot.branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  private async publishPaymentSucceeded(payment: any, orderSnapshot: any, correlationId: string): Promise<void> {
    const event: DomainEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: EVENT_NAMES.PAYMENT_SUCCEEDED,
      version: 1,
      data: {
        paymentId: payment.id,
        orderId: orderSnapshot.orderId,
        orderNumber: orderSnapshot.orderNumber,
        customerId: orderSnapshot.customerId ?? '',
        amount: payment.amount.toString(),
        currency: payment.currency,
        method: payment.method,
        transactionId: payment.transactionId,
        branchId: payment.branchId ?? orderSnapshot.branchId,
        succeededAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId: payment.branchId ?? orderSnapshot.branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  private async publishPaymentFailed(payment: any, orderSnapshot: any, outcome: PaymentVerificationOutcome, correlationId: string): Promise<void> {
    const event: DomainEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: EVENT_NAMES.PAYMENT_FAILED,
      version: 1,
      data: {
        paymentId: payment.id,
        orderId: orderSnapshot.orderId,
        orderNumber: orderSnapshot.orderNumber,
        customerId: orderSnapshot.customerId ?? '',
        amount: payment.amount.toString(),
        currency: payment.currency,
        method: payment.method,
        reason: outcome,
        branchId: payment.branchId ?? orderSnapshot.branchId,
        failedAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId: payment.branchId ?? orderSnapshot.branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  private async publishPaymentRefunded(payment: any, orderSnapshot: any, reason: string): Promise<void> {
    const event: DomainEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: EVENT_NAMES.PAYMENT_REFUNDED,
      version: 1,
      data: {
        paymentId: payment.id,
        orderId: orderSnapshot.orderId,
        orderNumber: orderSnapshot.orderNumber,
        customerId: orderSnapshot.customerId ?? '',
        amount: payment.amount.toString(),
        currency: payment.currency,
        reason,
        branchId: payment.branchId ?? orderSnapshot.branchId,
        refundedAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId: payment.id,
      branchId: payment.branchId ?? orderSnapshot.branchId,
    };

    await this.transactionalOutbox.save(event);
  }
}