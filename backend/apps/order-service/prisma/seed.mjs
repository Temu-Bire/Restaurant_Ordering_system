// Order Service seed — idempotent demo data for the branchless order schema.
// Run: node prisma/seed.mjs   (or the service's seed script)
// Food/table names and prices below are denormalized snapshots of the catalog
// seed (plain strings in this schema — no cross-service client use).
// Tables, reservations and delivery settings live in catalog-service.
// Outbox/Inbox are runtime infra tables and are intentionally not seeded.
import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client-order';

const serviceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
config({ path: path.join(serviceRoot, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set (expected in apps/order-service/.env)');
  process.exit(1);
}

function resolveSchema() {
  try {
    return new URL(connectionString).searchParams.get('schema') ?? 'orders';
  } catch {
    return 'orders';
  }
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }, { schema: resolveSchema() }),
});

// Catalog snapshot: { foodId, name, price } (mirrors catalog seed)
const FOODS = {
  DORO_WAT: { id: 'f0000000-0000-4000-8000-000000000001', name: 'Doro Wat', price: '450.00' },
  TIBS: { id: 'f0000000-0000-4000-8000-000000000002', name: 'Sizzling Tibs', price: '520.00' },
  FUL: { id: 'f0000000-0000-4000-8000-000000000003', name: 'Ful Medames', price: '180.00' },
  BUNA: { id: 'f0000000-0000-4000-8000-000000000005', name: 'Ethiopian Coffee (Buna)', price: '60.00' },
  MANGO_JUICE: { id: 'f0000000-0000-4000-8000-000000000006', name: 'Fresh Mango Juice', price: '120.00' },
};

// Catalog table snapshots: { tableId, label } (mirrors catalog seed)
const TABLES = {
  T01: { id: '10000000-0000-4000-8000-000000000001', label: 'T01' },
  T02: { id: '10000000-0000-4000-8000-000000000002', label: 'T02' },
};

const CUSTOMER_ID = '50000000-0000-4000-8000-000000000001';

function totals(items) {
  const subtotal = items.reduce((acc, i) => acc + Number(i.unitPrice) * i.quantity, 0);
  return subtotal;
}

async function main() {
  const hour = 60 * 60 * 1000;
  const now = Date.now();

  const orders = [
    {
      id: '20000000-0000-4000-8000-000000000001',
      customerId: CUSTOMER_ID,
      customerName: 'Dawit Alemu',
      customerPhone: '+251911000001',
      type: 'DELIVERY',
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      addressId: '80000000-0000-4000-8000-000000000001',
      deliveryAddressText: 'Bole, Friendship Park area, House 12',
      deliveryFee: '50.00',
      deliveryDistanceKm: '3.50',
      createdAt: new Date(now - 3 * hour),
      items: [
        { id: '30000000-0000-4000-8000-000000000001', food: FOODS.DORO_WAT, quantity: 1 },
        { id: '30000000-0000-4000-8000-000000000002', food: FOODS.TIBS, quantity: 1 },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000002',
      customerId: null,
      customerName: 'Walk-in Guest',
      customerPhone: '+251911000009',
      type: 'DINE_IN',
      status: 'PREPARING',
      paymentStatus: 'PENDING',
      tableId: TABLES.T02.id,
      tableLabel: TABLES.T02.label,
      partySize: 4,
      prepTimeMinutes: 20,
      createdAt: new Date(now - 30 * 60 * 1000),
      items: [
        { id: '30000000-0000-4000-8000-000000000003', food: FOODS.TIBS, quantity: 2 },
        { id: '30000000-0000-4000-8000-000000000004', food: FOODS.BUNA, quantity: 2 },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000003',
      customerId: CUSTOMER_ID,
      customerName: 'Dawit Alemu',
      customerPhone: '+251911000001',
      type: 'TAKEAWAY',
      status: 'READY',
      paymentStatus: 'PAID',
      pickupInstructions: 'Call on arrival',
      createdAt: new Date(now - 45 * 60 * 1000),
      items: [
        { id: '30000000-0000-4000-8000-000000000005', food: FOODS.FUL, quantity: 1 },
        { id: '30000000-0000-4000-8000-000000000006', food: FOODS.MANGO_JUICE, quantity: 1 },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000004',
      customerId: null,
      customerName: 'Hana Girma',
      customerPhone: '+251911000010',
      type: 'DINE_IN',
      status: 'PENDING',
      paymentStatus: 'PENDING',
      tableId: TABLES.T01.id,
      tableLabel: TABLES.T01.label,
      partySize: 2,
      createdAt: new Date(now - 5 * 60 * 1000),
      items: [
        { id: '30000000-0000-4000-8000-000000000007', food: FOODS.DORO_WAT, quantity: 1 },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000005',
      customerId: CUSTOMER_ID,
      customerName: 'Dawit Alemu',
      customerPhone: '+251911000001',
      type: 'DELIVERY',
      status: 'OUT_FOR_DELIVERY',
      paymentStatus: 'PAID',
      addressId: '80000000-0000-4000-8000-000000000001',
      deliveryAddressText: 'Bole, Friendship Park area, House 12',
      deliveryFee: '50.00',
      deliveryDistanceKm: '3.50',
      createdAt: new Date(now - 1 * hour),
      items: [
        { id: '30000000-0000-4000-8000-000000000008', food: FOODS.FUL, quantity: 2 },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000006',
      customerId: CUSTOMER_ID,
      customerName: 'Dawit Alemu',
      customerPhone: '+251911000001',
      type: 'TAKEAWAY',
      status: 'CANCELLED',
      paymentStatus: 'FAILED',
      createdAt: new Date(now - 26 * hour),
      items: [
        { id: '30000000-0000-4000-8000-000000000009', food: FOODS.BUNA, quantity: 1 },
      ],
    },
  ];

  for (const order of orders) {
    const items = order.items.map((i) => ({
      id: i.id,
      foodId: i.food.id,
      name: i.food.name,
      unitPrice: i.food.price,
      quantity: i.quantity,
    }));
    const subtotal = totals(items);
    const deliveryFee = order.deliveryFee ?? '0.00';
    const tax = (subtotal * 0.15).toFixed(2);
    const total = (subtotal + Number(deliveryFee) + Number(tax)).toFixed(2);

    const { items: _items, ...orderData } = order;
    await prisma.order.upsert({
      where: { id: order.id },
      create: {
        ...orderData,
        subtotal: subtotal.toFixed(2),
        deliveryFee,
        tax,
        total,
        items: { create: items },
      },
      update: {
        ...orderData,
        subtotal: subtotal.toFixed(2),
        deliveryFee,
        tax,
        total,
      },
    });
  }

  console.log('Order seed complete: Order 6, OrderItem 9');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
