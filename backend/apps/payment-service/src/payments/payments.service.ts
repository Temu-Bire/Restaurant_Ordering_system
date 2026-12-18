import {
  BadRequestException,
  ForbiddenException,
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
import { Role } from '@app/contracts/roles.js';
import type { JwtPayload } from '@app/contracts/roles.js';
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
      orderNumber: payment.orderSnapshot?.orderNumber ?? undefined,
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
    status?: PaymentStatus,
  ): Promise<{ data: PaymentResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (status) where.status = status;

    const [payments, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { orderSnapshot: { select: { orderNumber: true } } },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data: payments.map((p) => this.toPaymentResponse(p)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { orderSnapshot: { select: { orderNumber: true } } },
    });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async findByOrderId(orderId: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId },
      include: { orderSnapshot: { select: { orderNumber: true } } },
    });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async findByTxRef(txRef: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({
      where: { txRef },
      include: { orderSnapshot: { select: { orderNumber: true } } },
    });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async findByReceipt(receipt: string): Promise<PaymentResponse | null> {
    const payment = await this.prisma.payment.findUnique({
      where: { receipt },
      include: { orderSnapshot: { select: { orderNumber: true } } },
    });
    return payment ? this.toPaymentResponse(payment) : null;
  }

  async record(dto: RecordPaymentDto, recordedById: string): Promise<PaymentResponse> {
    // Resolve order snapshot by UUID or display code ("ORD-123").
    const codeMatch = /^ORD-(\d+)$/i.exec(dto.orderId.trim());
    const orderSnapshot = codeMatch
      ? await this.prisma.orderSnapshot.findFirst({
          where: { orderNumber: parseInt(codeMatch[1], 10) },
        })
      : await this.prisma.orderSnapshot.findUnique({
          where: { orderId: dto.orderId },
        });

    if (!orderSnapshot) {
      throw new NotFoundException('Order not found (no local snapshot)');
    }

    const existing = await this.prisma.payment.findUnique({
      where: { orderId: orderSnapshot.orderId },
    });
    if (existing?.paid) {
      throw new BadRequestException('Payment has already been recorded as paid for this order');
    }

    const amount = new Prisma.Decimal(dto.amount).toDecimalPlaces(2);
    const expectedAmount = orderSnapshot.amount.toNumber();

    if (Math.abs(amount.toNumber() - expectedAmount) > 0.01) {
      throw new BadRequestException('Payment amount does not match order total');
    }

    const receipt = dto.paid ? await this.receiptService.nextReceipt() : null;
    const now = new Date();

    try {
      const payment = await this.prisma.$transaction(async (tx) => {
        const saved = await tx.payment.upsert({
          where: { orderId: orderSnapshot.orderId },
          update: {
            customerId: orderSnapshot.customerId,
            amount,
            currency: orderSnapshot.currency,
            method: dto.method as PaymentMethod,
            paid: dto.paid,
            status: dto.paid ? PaymentStatus.PAID : PaymentStatus.PENDING,
            receipt,
            recordedById,
            verifiedAt: dto.paid ? now : null,
          },
          create: {
            orderId: orderSnapshot.orderId,
            customerId: orderSnapshot.customerId,
            amount,
            currency: orderSnapshot.currency,
            method: dto.method as PaymentMethod,
            paid: dto.paid,
            status: dto.paid ? PaymentStatus.PAID : PaymentStatus.PENDING,
            receipt,
            recordedById,
            verifiedAt: dto.paid ? now : null,
          },
          include: { orderSnapshot: { select: { orderNumber: true } } },
        });

        // If paid, publish payment.succeeded atomically with the record.
        if (dto.paid) {
          await this.publishPaymentSucceeded(
            saved,
            orderSnapshot,
            saved.txRef ?? saved.id,
            tx,
          );
        }

        return saved;
      });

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
  ): Promise<PaymentResponse> {
    // Get order data from local snapshot (created by payment.requested event consumer).
    // The order outbox publishes asynchronously, so poll briefly while the snapshot
    // is being created instead of failing immediately during checkout.
    let orderSnapshot = await this.prisma.orderSnapshot.findUnique({
      where: { orderId },
    });
    for (let attempt = 0; !orderSnapshot && attempt < 40; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      orderSnapshot = await this.prisma.orderSnapshot.findUnique({
        where: { orderId },
      });
    }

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
        orderId,
        callbackUrl: `${appUrl}/api/payments/webhook/chapa`,
        returnUrl: `${frontendUrl}/customer/orders/${orderId}/track?tx_ref=${txRef}`,
        customization: {
          title: 'Arif Food Order Checkout',
          description: `Payment for Order #${orderSnapshot.orderNumber}`,
        },
      } as InitializePaymentParams);

      checkoutUrl = chapaInit.checkoutUrl;
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.payment.upsert({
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
        },
      });

      // Publish payment.requested atomically with the payment record.
      await this.publishPaymentInitiated(saved, orderSnapshot, actorId ?? 'system', tx);

      return saved;
    });

    return this.toPaymentResponse(payment);
  }

  async verify(
    paymentIdOrOrderId: string,
    dto: VerifyPaymentDto,
    trustedOutcome = false,
    actor?: JwtPayload,
  ): Promise<VerifyPaymentResult> {
    let payment = await this.prisma.payment.findFirst({
      where: {
        OR: [
          { id: paymentIdOrOrderId },
          { orderId: paymentIdOrOrderId },
          { txRef: paymentIdOrOrderId },
        ],
      },
      include: { orderSnapshot: true },
    });

    // Race condition: order was placed but the payment.requested event hasn't
    // been consumed yet. If we have an order snapshot, auto-initiate now so
    // the customer isn't blocked.
    if (!payment) {
      const snapshot = await this.prisma.orderSnapshot.findUnique({
        where: { orderId: paymentIdOrOrderId },
      });
      if (snapshot) {
        this.logger.log(
          `Payment record missing for order ${paymentIdOrOrderId} but snapshot exists — auto-initiating`,
        );
        await this.initiate(
          paymentIdOrOrderId,
          { provider: 'Chapa' },
          snapshot.customerId ?? undefined,
          'CUSTOMER',
        );
        payment = await this.prisma.payment.findFirst({
          where: { orderId: paymentIdOrOrderId },
          include: { orderSnapshot: true },
        });
      }
    }

    if (!payment) {
      throw new NotFoundException('Payment record not found');
    }

    const orderSnapshot = payment.orderSnapshot;
    if (!orderSnapshot) {
      throw new NotFoundException('Order snapshot not found for payment');
    }

    // A verification call identified by order/payment id must not be able to
    // probe the provider with an unrelated transaction reference.
    if (dto.transactionRef && payment.txRef && dto.transactionRef !== payment.txRef) {
      throw new BadRequestException('Transaction reference does not match payment');
    }

    // Customers may only verify their own orders; staff may verify any.
    if (
      actor &&
      actor.globalRole === Role.CUSTOMER &&
      orderSnapshot.customerId &&
      orderSnapshot.customerId !== actor.sub
    ) {
      throw new ForbiddenException(
        'You can only verify payments for your own orders',
      );
    }

    const txRef = payment.txRef || dto.transactionRef || undefined;
    const outcome = trustedOutcome && dto.outcome
      ? dto.outcome
      : await this.resolveOutcome(payment, txRef, dto.outcome);

    if (outcome === PaymentVerificationOutcome.PENDING) {
      return {
        success: false,
        outcome,
        payment: this.toPaymentResponse(payment),
      };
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

      // Persist the domain event atomically with the payment change.
      if (isSuccess) {
        await this.publishPaymentSucceeded(
          updated,
          orderSnapshot,
          payment.txRef ?? payment.id,
          tx,
        );
      } else {
        await this.publishPaymentFailed(
          updated,
          orderSnapshot,
          outcome,
          payment.txRef ?? payment.id,
          tx,
        );
      }

      return updated;
    });

    return {
      success: isSuccess,
      outcome,
      payment: this.toPaymentResponse(updatedPayment),
    };
  }

  /**
   * Determine the real outcome from the provider. Client hints are never
   * trusted for success: without a provider result the only way to mark a
   * payment paid is via an authenticated staff cash record or an explicit
   * sandbox flag. With no client hint (for example the return-to-tracking
   * verification call) an unavailable provider leaves the payment PENDING.
   */
  private async resolveOutcome(
    payment: any,
    txRef: string | undefined,
    clientHint?: PaymentVerificationOutcome,
  ): Promise<PaymentVerificationOutcome> {
    if (payment.status === PaymentStatus.PAID) {
      return PaymentVerificationOutcome.SUCCESS;
    }

    // Explicit development sandbox: the in-app checkout outcome is authoritative.
    if (process.env.PAYMENT_SANDBOX === 'true') {
      return this.sandboxOutcome(clientHint);
    }

    if (
      this.chapa &&
      payment.provider?.toLowerCase() === 'chapa' &&
      txRef &&
      payment.status !== PaymentStatus.PAID
    ) {
      try {
        const chapaRes = await this.chapa.verify(txRef);
        const status = chapaRes.data?.status?.toLowerCase();

        if (chapaRes.data?.currency && chapaRes.data.currency.toUpperCase() !== 'ETB') {
          this.logger.warn(`Currency mismatch: expected ETB, received ${chapaRes.data.currency}`);
          throw new BadRequestException('Invalid payment currency');
        }

        if (chapaRes.data?.amount) {
          const paidAmount = Number(chapaRes.data.amount);
          const expectedAmount = payment.amount.toNumber();
          if (paidAmount > 0 && Math.abs(paidAmount - expectedAmount) > 0.01) {
            this.logger.warn(
              `Amount mismatch for ${txRef}: expected ${expectedAmount}, received ${paidAmount}`,
            );
            throw new BadRequestException('Payment amount does not match order total');
          }
        }

        if (status === 'success' && chapaRes.status === 'success') {
          return PaymentVerificationOutcome.SUCCESS;
        }
        if (status === 'failed') {
          return PaymentVerificationOutcome.FAILED;
        }
        return PaymentVerificationOutcome.PENDING;
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        if (this.chapa.getEnvironment() === 'TEST') {
          this.logger.warn(
            `Chapa TEST verification unavailable (${String(err)}); using sandbox outcome`,
          );
          return this.sandboxOutcome(clientHint);
        }
        this.logger.error(`Chapa gateway check returned error in LIVE mode: ${String(err)}`);
        throw new BadRequestException('Payment gateway verification failed');
      }
    }

    if (payment.status === PaymentStatus.PAID) {
      return PaymentVerificationOutcome.SUCCESS;
    }

    return this.sandboxOutcome(clientHint);
  }

  private sandboxOutcome(
    clientHint?: PaymentVerificationOutcome,
  ): PaymentVerificationOutcome {
    if (process.env.PAYMENT_SANDBOX === 'true') {
      this.logger.warn(
        clientHint
          ? 'PAYMENT_SANDBOX enabled: accepting client outcome for testing'
          : 'PAYMENT_SANDBOX enabled: no client outcome supplied, leaving payment pending',
      );
      return clientHint ?? PaymentVerificationOutcome.PENDING;
    }
    throw new BadRequestException(
      'Payment cannot be verified: no provider verification is available',
    );
  }

  async handleWebhook(
    payload: any,
    signature?: string,
    rawBody?: string | Buffer,
  ): Promise<{ status: string; processed: boolean }> {
    const txRef = payload?.tx_ref || payload?.data?.tx_ref;
    if (!txRef) {
      throw new BadRequestException('Webhook payload missing tx_ref');
    }

    if (this.chapa) {
      if (!signature) {
        this.logger.warn(`Rejected Chapa webhook without signature for txRef: ${txRef}`);
        throw new BadRequestException('Missing webhook signature');
      }
      const isValid = this.chapa.verifyWebhookSignature(signature, rawBody ?? payload);
      if (!isValid) {
        this.logger.warn(`Invalid Chapa webhook signature for txRef: ${txRef}`);
        throw new BadRequestException('Invalid webhook signature');
      }
    }

    const status = (payload?.status || payload?.data?.status || '').toLowerCase();
    if (status === 'pending') {
      return { status: 'pending', processed: false };
    }

    const outcome =
      status === 'success'
        ? PaymentVerificationOutcome.SUCCESS
        : PaymentVerificationOutcome.FAILED;

    const result = await this.verify(
      txRef,
      {
        outcome,
        transactionRef: txRef,
      },
      true,
    );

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
    if (payment.status === PaymentStatus.REFUNDED) {
      return this.toPaymentResponse(payment);
    }
    if (payment.status !== PaymentStatus.PAID) {
      throw new BadRequestException('Can only refund paid payments');
    }

    const orderSnapshot = payment.orderSnapshot;
    if (!orderSnapshot) {
      throw new NotFoundException('Order snapshot not found for payment');
    }

    // Ask the provider for a refund when one is configured. A failure in TEST
    // is logged and the local refund still proceeds; LIVE failures abort.
    if (this.chapa && payment.provider?.toLowerCase() === 'chapa' && payment.txRef) {
      try {
        await this.chapa.refund(payment.txRef, payment.amount.toNumber());
      } catch (err) {
        if (this.chapa.getEnvironment() !== 'TEST') {
          throw err;
        }
        this.logger.warn(`Chapa refund skipped in TEST mode: ${String(err)}`);
      }
    }

    const updatedPayment = await this.prisma.$transaction(async (tx) => {
      await tx.refund.create({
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

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.REFUNDED,
          paid: false,
        },
      });

      await this.publishPaymentRefunded(updated, orderSnapshot, reason, tx);
      return updated;
    });

    return this.toPaymentResponse(updatedPayment);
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
      },
      update: {
        orderNumber: data.orderNumber,
        customerId: data.customerId,
        customerName: data.customerName,
        amount: new Prisma.Decimal(data.amount),
        currency: data.currency,
        method: data.method,
      },
    });
  }

  private async publishPaymentInitiated(payment: any, orderSnapshot: any, correlationId: string, tx?: unknown): Promise<void> {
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
        requestedAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId,
    };

    await this.transactionalOutbox.save(event, tx);
  }

  private async publishPaymentSucceeded(payment: any, orderSnapshot: any, correlationId: string, tx?: unknown): Promise<void> {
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
        succeededAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId,
    };

    await this.transactionalOutbox.save(event, tx);
  }

  private async publishPaymentFailed(payment: any, orderSnapshot: any, outcome: PaymentVerificationOutcome, correlationId: string, tx?: unknown): Promise<void> {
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
        failedAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId,
    };

    await this.transactionalOutbox.save(event, tx);
  }

  private async publishPaymentRefunded(payment: any, orderSnapshot: any, reason: string, tx?: unknown): Promise<void> {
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
        refundedAt: new Date().toISOString(),
      },
      occurredAt: new Date().toISOString(),
      correlationId: payment.id,
    };

    await this.transactionalOutbox.save(event, tx);
  }
}