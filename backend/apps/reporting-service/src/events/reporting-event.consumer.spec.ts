import { Prisma } from '@prisma/client-reporting';
import { ReportingEventConsumer } from './reporting-event.consumer.js';

/**
 * Regression coverage for the report aggregate helpers: Prisma rejects atomic
 * operations inside `create` and Int columns must not receive Decimals. The
 * consumer previously wrote `{ increment: Decimal }` into `create`, which made
 * every `order.placed` / `payment.succeeded` event dead-letter.
 */
describe('ReportingEventConsumer aggregates', () => {
  const upserts: Array<{ model: string; args: any }> = [];

  const makeTx = () => {
    const record = (model: string) => async (args: any) => {
      upserts.push({ model, args });
      return undefined;
    };
    return {
      dailySales: {
        upsert: record('dailySales'),
        findUnique: async () => null,
        update: async () => undefined,
      },
      orderStatistics: { upsert: record('orderStatistics') },
      menuItemSales: { upsert: record('menuItemSales') },
      paymentStatistics: { upsert: record('paymentStatistics') },
      branchSales: {
        upsert: record('branchSales'),
        findUnique: async () => null,
        update: async () => undefined,
      },
    };
  };

  const prisma = {
    $transaction: async (fn: (tx: any) => Promise<void>) => fn(makeTx()),
  };

  const consumer = new ReportingEventConsumer(
    {} as any,
    {} as any,
    prisma as any,
    {} as any,
  );

  const placed = {
    orderId: 'order-1',
    orderNumber: 1,
    customerId: 'customer-1',
    customerName: 'Customer',
    customerPhone: '+251900000000',
    placedAt: '2026-12-14T10:00:00.000Z',
    type: 'DINE_IN',
    status: 'PENDING',
    subtotal: '100',
    deliveryFee: '0',
    tax: '15',
    total: '115',
    items: [
      {
        orderItemId: 'item-1',
        foodId: 'food-1',
        name: 'Rice Pudding',
        unitPrice: '50',
        quantity: 2,
      },
    ],
  };

  const run = (handler: string, data: unknown) =>
    (consumer as any)[handler](data, 'correlation-id');

  beforeEach(() => {
    upserts.length = 0;
  });

  it('writes plain numbers for Int counters in create and atomic ops in update', async () => {
    await run('handleOrderPlaced', placed);

    const daily = upserts.find((u) => u.model === 'dailySales')!;
    expect(daily.args.create.totalOrders).toBe(1);
    expect(daily.args.update.totalOrders).toEqual({ increment: 1 });

    const stats = upserts.find((u) => u.model === 'orderStatistics')!;
    expect(stats.args.create.totalOrders).toBe(1);
    expect(stats.args.create.dineInOrders).toBe(1);
    expect(stats.args.update.totalOrders).toEqual({ increment: 1 });
    expect(stats.args.update.dineInOrders).toEqual({ increment: 1 });

    const menu = upserts.find((u) => u.model === 'menuItemSales')!;
    expect(menu.args.create.quantitySold).toBe(2);
    expect(menu.args.create.orderCount).toBe(1);
    expect(menu.args.create.revenue).toBeInstanceOf(Prisma.Decimal);
    expect(menu.args.update.quantitySold).toEqual({ increment: 2 });
  });

  it('adds Decimal amounts to sales in create while keeping Int counts numeric', async () => {
    await run('handlePaymentSucceeded', {
      paymentId: 'payment-1',
      orderId: 'order-1',
      amount: '115',
      method: 'MOBILE',
      succeededAt: '2026-12-14T10:05:00.000Z',
    });

    const daily = upserts.find((u) => u.model === 'dailySales')!;
    expect(daily.args.create.mobileSales).toBeInstanceOf(Prisma.Decimal);
    expect(daily.args.create.mobileSales.toString()).toBe('115');
    expect(daily.args.update.mobileSales.increment).toBeInstanceOf(Prisma.Decimal);

    const payments = upserts.find((u) => u.model === 'paymentStatistics')!;
    expect(payments.args.create.totalPayments).toBe(1);
    expect(payments.args.update.successfulPayments).toEqual({ increment: 1 });
    expect(payments.args.update.mobileAmount.increment).toBeInstanceOf(
      Prisma.Decimal,
    );
  });

  it('never puts atomic operations in a create payload', async () => {
    await run('handleOrderPlaced', placed);
    await run('handlePaymentSucceeded', {
      paymentId: 'payment-1',
      orderId: 'order-1',
      amount: '115',
      method: 'CASH',
      succeededAt: '2026-12-14T10:05:00.000Z',
    });
    await run('handleOrderCancelled', {
      orderId: 'order-1',
      cancelledAt: '2026-12-14T10:10:00.000Z',
      reason: 'customer',
    });

    for (const { args } of upserts) {
      for (const value of Object.values(args.create ?? {})) {
        expect(
          value instanceof Prisma.Decimal ||
            !(typeof value === 'object' && value !== null && 'increment' in value),
        ).toBe(true);
      }
    }
  });
});
