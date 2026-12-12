// Order Service seed — idempotent demo data (>=3 rows per business table).
// Run: node scripts/seed-order.mjs   (or: npm.cmd run seed:order)
// Branch/food IDs, names and prices below are denormalized snapshots of the
// catalog seed (plain strings in this schema — no cross-service client use).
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

// --- Fixed demo IDs (branch/food IDs mirror the catalog seed) ---------------
const BRANCHES = {
  MAIN: '11111111-1111-4111-8111-111111111111',
  PIASSA: '22222222-2222-4222-8222-222222222222',
  CMC: '33333333-3333-4333-8333-333333333333',
};

// Catalog snapshot: { foodId, name, globalPrice }
const FOODS = {
  DORO_WAT: { id: 'f0000000-0000-4000-8000-000000000001', name: 'Doro Wat', price: '450.00' },
  TIBS: { id: 'f0000000-0000-4000-8000-000000000002', name: 'Sizzling Tibs', price: '520.00' },
  FUL: { id: 'f0000000-0000-4000-8000-000000000003', name: 'Ful Medames', price: '180.00' },
  KINCHE: { id: 'f0000000-0000-4000-8000-000000000004', name: 'Kinche', price: '160.00' },
  BUNA: { id: 'f0000000-0000-4000-8000-000000000005', name: 'Ethiopian Coffee (Buna)', price: '60.00' },
  MANGO_JUICE: { id: 'f0000000-0000-4000-8000-000000000006', name: 'Fresh Mango Juice', price: '120.00' },
  BAKLAVA: { id: 'f0000000-0000-4000-8000-000000000007', name: 'Baklava', price: '150.00' },
  RICE_PUDDING: { id: 'f0000000-0000-4000-8000-000000000008', name: 'Rice Pudding', price: '130.00' },
};

const TABLES = {
  MAIN_T01: '10000000-0000-4000-8000-000000000001',
  MAIN_T02: '10000000-0000-4000-8000-000000000002',
  MAIN_T03: '10000000-0000-4000-8000-000000000003',
  PIASSA_P01: '10000000-0000-4000-8000-000000000004',
  CMC_C01: '10000000-0000-4000-8000-000000000005',
  CMC_C02: '10000000-0000-4000-8000-000000000006',
};

const ORDERS = {
  O1: '09000000-0000-4000-8000-000000000001',
  O2: '09000000-0000-4000-8000-000000000002',
  O3: '09000000-0000-4000-8000-000000000003',
  O4: '09000000-0000-4000-8000-000000000004',
  O5: '09000000-0000-4000-8000-000000000005',
  O6: '09000000-0000-4000-8000-000000000006',
};

// Placeholder customer IDs (identity owns users; this schema stores plain IDs).
const CUSTOMERS = {
  SELAM: 'c5000000-0000-4000-8000-000000000001',
  ALEMAYEHU: 'c5000000-0000-4000-8000-000000000002',
  TIGIST: 'c5000000-0000-4000-8000-000000000003',
  YONAS: 'c5000000-0000-4000-8000-000000000004',
  HANNA: 'c5000000-0000-4000-8000-000000000005',
  SAMUEL: 'c5000000-0000-4000-8000-000000000006',
  MERON: 'c5000000-0000-4000-8000-000000000007',
  DAWIT: 'c5000000-0000-4000-8000-000000000008',
};

const TAX_RATE = 0.15;

function totals(items, deliveryFee = 0) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, 0);
  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  return {
    subtotal: subtotal.toFixed(2),
    deliveryFee: Number(deliveryFee).toFixed(2),
    tax: tax.toFixed(2),
    total: (subtotal + tax + Number(deliveryFee)).toFixed(2),
  };
}

function daysFromNow(days, hour) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  date.setHours(hour, 0, 0, 0);
  return date;
}

async function main() {
  // RestaurantTable (6) — unique per (branchId, name). Created before orders
  // because Order.tableId is a foreign key. activeOrderId is a plain string,
  // patched after the orders exist (below).
  const tables = [
    { id: TABLES.MAIN_T01, branchId: BRANCHES.MAIN, name: 'T01', seats: 4, status: 'FREE', section: 'Main Hall' },
    { id: TABLES.MAIN_T02, branchId: BRANCHES.MAIN, name: 'T02', seats: 2, status: 'OCCUPIED', section: 'Main Hall' },
    { id: TABLES.MAIN_T03, branchId: BRANCHES.MAIN, name: 'T03', seats: 6, status: 'AVAILABLE', section: 'Terrace' },
    { id: TABLES.PIASSA_P01, branchId: BRANCHES.PIASSA, name: 'P01', seats: 4, status: 'AVAILABLE', section: 'Main Hall' },
    { id: TABLES.CMC_C01, branchId: BRANCHES.CMC, name: 'C01', seats: 4, status: 'RESERVED', section: 'Main Hall' },
    { id: TABLES.CMC_C02, branchId: BRANCHES.CMC, name: 'C02', seats: 8, status: 'CLEANING', section: 'Private' },
  ];
  for (const table of tables) {
    await prisma.restaurantTable.upsert({
      where: { branchId_name: { branchId: table.branchId, name: table.name } },
      create: { ...table, activeOrderId: null },
      update: table,
    });
  }

  // Order + OrderItem (6 orders; unitPrice snapshots include branch overrides:
  // Doro Wat @Main 480.00, Buna @Main 50.00, Fresh Mango Juice @Piassa 140.00)
  const orderDefs = [
    {
      id: ORDERS.O1, idempotencyKey: 'seed-order-001', branchId: BRANCHES.MAIN,
      customerId: CUSTOMERS.SELAM, customerName: 'Selam Tesfaye', customerPhone: '+251 911 000 001',
      type: 'DINE_IN', status: 'COMPLETED', paymentStatus: 'PAID',
      tableId: TABLES.MAIN_T02, tableLabel: 'T02', partySize: 2, prepTimeMinutes: 25,
      paymentId: 'seed-payment-001',
      items: [
        { food: FOODS.DORO_WAT, unitPrice: '480.00', quantity: 1 },
        { food: FOODS.BUNA, unitPrice: '50.00', quantity: 2 },
      ],
    },
    {
      id: ORDERS.O2, idempotencyKey: 'seed-order-002', branchId: BRANCHES.MAIN,
      customerId: CUSTOMERS.ALEMAYEHU, customerName: 'Alemayehu Bekele', customerPhone: '+251 911 000 002',
      type: 'TAKEAWAY', status: 'PREPARING', paymentStatus: 'PENDING',
      pickupInstructions: 'Call on arrival',
      items: [
        { food: FOODS.TIBS, unitPrice: '520.00', quantity: 1 },
        { food: FOODS.MANGO_JUICE, unitPrice: '120.00', quantity: 1 },
      ],
    },
    {
      id: ORDERS.O3, idempotencyKey: 'seed-order-003', branchId: BRANCHES.MAIN,
      customerId: CUSTOMERS.SELAM, customerName: 'Selam Tesfaye', customerPhone: '+251 911 000 001',
      type: 'DELIVERY', status: 'OUT_FOR_DELIVERY', paymentStatus: 'PAID',
      deliveryAddressText: 'CMC Road, House 123, Addis Ababa', deliveryDistanceKm: '7.50',
      paymentId: 'seed-payment-003',
      items: [
        { food: FOODS.DORO_WAT, unitPrice: '480.00', quantity: 2 },
        { food: FOODS.FUL, unitPrice: '180.00', quantity: 1 },
      ],
      deliveryFee: '100.00',
    },
    {
      id: ORDERS.O4, idempotencyKey: 'seed-order-004', branchId: BRANCHES.PIASSA,
      customerId: CUSTOMERS.TIGIST, customerName: 'Tigist Mekonnen', customerPhone: '+251 911 000 003',
      type: 'DINE_IN', status: 'CONFIRMED', paymentStatus: 'PENDING',
      tableId: TABLES.PIASSA_P01, tableLabel: 'P01', partySize: 4,
      items: [
        { food: FOODS.KINCHE, unitPrice: '160.00', quantity: 1 },
        { food: FOODS.BUNA, unitPrice: '60.00', quantity: 2 },
      ],
    },
    {
      id: ORDERS.O5, idempotencyKey: 'seed-order-005', branchId: BRANCHES.CMC,
      customerId: CUSTOMERS.YONAS, customerName: 'Yonas Girma', customerPhone: '+251 911 000 004',
      type: 'DELIVERY', status: 'DELIVERED', paymentStatus: 'PAID',
      deliveryAddressText: 'CMC Michael Sefer, Building 4, Addis Ababa', deliveryDistanceKm: '3.20',
      paymentId: 'seed-payment-005',
      items: [
        { food: FOODS.TIBS, unitPrice: '520.00', quantity: 1 },
        { food: FOODS.BAKLAVA, unitPrice: '150.00', quantity: 2 },
      ],
      deliveryFee: '60.00',
    },
    {
      id: ORDERS.O6, idempotencyKey: 'seed-order-006', branchId: BRANCHES.PIASSA,
      customerId: CUSTOMERS.YONAS, customerName: 'Yonas Girma', customerPhone: '+251 911 000 004',
      type: 'TAKEAWAY', status: 'CANCELLED', paymentStatus: 'FAILED',
      items: [
        { food: FOODS.RICE_PUDDING, unitPrice: '130.00', quantity: 1 },
        { food: FOODS.MANGO_JUICE, unitPrice: '140.00', quantity: 1 },
      ],
    },
  ];

  let itemSeq = 0;
  for (const def of orderDefs) {
    const { items, deliveryFee = 0, ...order } = def;
    const data = { ...order, ...totals(items, deliveryFee) };
    await prisma.order.upsert({ where: { id: data.id }, create: data, update: data });

    for (const item of items) {
      itemSeq += 1;
      const itemData = {
        id: `0a000000-0000-4000-8000-${String(itemSeq).padStart(12, '0')}`,
        orderId: data.id,
        foodId: item.food.id,
        name: item.food.name,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      };
      await prisma.orderItem.upsert({ where: { id: itemData.id }, create: itemData, update: itemData });
    }
  }

  // Patch the occupied table now that its order exists.
  await prisma.restaurantTable.update({
    where: { id: TABLES.MAIN_T02 },
    data: { activeOrderId: ORDERS.O1 },
  });

  // Reservation (4)
  const reservations = [
    {
      id: '0b000000-0000-4000-8000-000000000001', branchId: BRANCHES.MAIN, tableId: TABLES.MAIN_T03,
      customerId: CUSTOMERS.HANNA, customerName: 'Hanna Desta', customerPhone: '+251 911 000 005',
      partySize: 4, reservationAt: daysFromNow(1, 19), durationMinutes: 90, status: 'CONFIRMED', orderId: null,
    },
    {
      id: '0b000000-0000-4000-8000-000000000002', branchId: BRANCHES.MAIN, tableId: TABLES.MAIN_T01,
      customerId: CUSTOMERS.SAMUEL, customerName: 'Samuel Kifle', customerPhone: '+251 911 000 006',
      partySize: 2, reservationAt: daysFromNow(2, 13), durationMinutes: 60, status: 'PENDING', orderId: null,
    },
    {
      id: '0b000000-0000-4000-8000-000000000003', branchId: BRANCHES.CMC, tableId: TABLES.CMC_C01,
      customerId: CUSTOMERS.MERON, customerName: 'Meron Alemu', customerPhone: '+251 911 000 007',
      partySize: 6, reservationAt: daysFromNow(-1, 18), durationMinutes: 120, status: 'COMPLETED', orderId: ORDERS.O5,
    },
    {
      id: '0b000000-0000-4000-8000-000000000004', branchId: BRANCHES.PIASSA, tableId: TABLES.PIASSA_P01,
      customerId: CUSTOMERS.DAWIT, customerName: 'Dawit Lemma', customerPhone: '+251 911 000 008',
      partySize: 3, reservationAt: daysFromNow(3, 12), durationMinutes: 60, status: 'CANCELLED', orderId: null,
    },
  ];
  for (const reservation of reservations) {
    await prisma.reservation.upsert({ where: { id: reservation.id }, create: reservation, update: reservation });
  }

  // DeliveryTier (9 = 3 per branch; no unique constraint, upsert by id)
  const tiers = [];
  let tierSeq = 0;
  const tierDefs = [
    { branchId: BRANCHES.MAIN, fees: ['50.00', '100.00', '150.00'] },
    { branchId: BRANCHES.PIASSA, fees: ['80.00', '120.00', '180.00'] },
    { branchId: BRANCHES.CMC, fees: ['60.00', '110.00', '160.00'] },
  ];
  for (const def of tierDefs) {
    const ranges = [
      { minDistance: '0.00', maxDistance: '5.00' },
      { minDistance: '5.00', maxDistance: '10.00' },
      { minDistance: '10.00', maxDistance: '15.00' },
    ];
    ranges.forEach((range, index) => {
      tierSeq += 1;
      tiers.push({
        id: `0d000000-0000-4000-8000-${String(tierSeq).padStart(12, '0')}`,
        branchId: def.branchId,
        ...range,
        fee: def.fees[index],
      });
    });
  }
  for (const tier of tiers) {
    await prisma.deliveryTier.upsert({ where: { id: tier.id }, create: tier, update: tier });
  }

  // DeliveryConfig (3) — unique per branchId.
  const deliveryConfigs = [
    {
      branchId: BRANCHES.MAIN, deliveryEnabled: true, restaurantAddress: 'Bole, Addis Ababa',
      restaurantLat: '9.005401', restaurantLng: '38.763611',
      maxDeliveryDistanceKm: '15.00', minDeliveryOrderAmount: '0.00',
    },
    {
      branchId: BRANCHES.PIASSA, deliveryEnabled: true, restaurantAddress: 'Piassa, Addis Ababa',
      restaurantLat: '9.024900', restaurantLng: '38.752500',
      maxDeliveryDistanceKm: '12.00', minDeliveryOrderAmount: '200.00',
    },
    {
      branchId: BRANCHES.CMC, deliveryEnabled: true, restaurantAddress: 'CMC, Addis Ababa',
      restaurantLat: '9.014200', restaurantLng: '38.806900',
      maxDeliveryDistanceKm: '15.00', minDeliveryOrderAmount: '0.00',
    },
  ];
  for (const deliveryConfig of deliveryConfigs) {
    await prisma.deliveryConfig.upsert({
      where: { branchId: deliveryConfig.branchId },
      create: deliveryConfig,
      update: deliveryConfig,
    });
  }

  const counts = {
    Order: await prisma.order.count(),
    OrderItem: await prisma.orderItem.count(),
    RestaurantTable: await prisma.restaurantTable.count(),
    Reservation: await prisma.reservation.count(),
    DeliveryTier: await prisma.deliveryTier.count(),
    DeliveryConfig: await prisma.deliveryConfig.count(),
  };
  console.log('Order seed complete:', counts);
}

main()
  .catch((error) => {
    console.error('Order seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
