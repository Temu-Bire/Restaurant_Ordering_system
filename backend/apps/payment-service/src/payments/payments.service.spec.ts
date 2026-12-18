import { PaymentsService } from './payments.service.js';
import { PaymentVerificationOutcome } from './dto/verify-payment.dto.js';

/**
 * Regression coverage for server-authoritative payment verification:
 * - a client cannot use an unrelated tx_ref to settle an order
 * - a return-to-tracking check without an outcome never fails or settles a
 *   sandbox payment by itself.
 */
describe('PaymentsService.verify', () => {
  const originalSandbox = process.env.PAYMENT_SANDBOX;

  const payment = {
    id: 'payment-1',
    orderId: 'order-1',
    customerId: 'customer-1',
    amount: { toNumber: () => 100 },
    currency: 'ETB',
    method: 'MOBILE',
    status: 'PENDING',
    paid: false,
    provider: 'Chapa',
    txRef: 'TX-OWN',
    transactionId: 'TX-OWN',
    checkoutUrl: null,
    receipt: null,
    verifiedAt: null,
    createdAt: new Date('2026-12-18T10:00:00.000Z'),
    updatedAt: new Date('2026-12-18T10:00:00.000Z'),
    orderSnapshot: { orderNumber: 42, customerId: 'customer-1' },
  };

  const prisma = {
    payment: { findFirst: async () => payment },
    orderSnapshot: { findUnique: async () => null },
    $transaction: async () => {
      throw new Error('verify should not write for these cases');
    },
  };

  const service = new PaymentsService(
    prisma as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    undefined,
  );

  const admin = {
    sub: 'admin-1',
    email: 'admin@example.com',
    globalRole: 'ADMIN',
  } as any;

  afterEach(() => {
    if (originalSandbox === undefined) delete process.env.PAYMENT_SANDBOX;
    else process.env.PAYMENT_SANDBOX = originalSandbox;
  });

  it('rejects a transaction reference that does not belong to the payment', async () => {
    await expect(
      service.verify('order-1', { transactionRef: 'TX-SOMEONE-ELSE' }, false, admin),
    ).rejects.toThrow('Transaction reference does not match payment');
  });

  it('leaves a sandbox payment pending when no client outcome is supplied', async () => {
    process.env.PAYMENT_SANDBOX = 'true';

    const result = await service.verify('order-1', {}, false, admin);

    expect(result.success).toBe(false);
    expect(result.outcome).toBe(PaymentVerificationOutcome.PENDING);
    expect(result.payment.status).toBe('PENDING');
    expect(result.payment.paid).toBe(false);
  });
});
