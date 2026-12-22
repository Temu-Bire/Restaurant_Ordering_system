// Catalog Service seed — idempotent demo data for the branchless catalog.
// Run: node prisma/seed.mjs   (or the service's seed script)
// Food/table IDs are duplicated as literals in the order-service seed as
// denormalized snapshots; services never import each other's clients.
import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client-catalog';

const serviceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
config({ path: path.join(serviceRoot, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set (expected in apps/catalog-service/.env)');
  process.exit(1);
}

function resolveSchema() {
  try {
    return new URL(connectionString).searchParams.get('schema') ?? 'catalog';
  } catch {
    return 'catalog';
  }
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }, { schema: resolveSchema() }),
});

const CATEGORIES = {
  MAINS: 'aaaa0000-0000-4000-8000-000000000001',
  BREAKFAST: 'aaaa0000-0000-4000-8000-000000000002',
  DRINKS: 'aaaa0000-0000-4000-8000-000000000003',
  DESSERTS: 'aaaa0000-0000-4000-8000-000000000004',
  SOFT_DRINKS: 'aaaa0000-0000-4000-8000-000000000005',
  ALCOHOLIC_DRINKS: 'aaaa0000-0000-4000-8000-000000000006',
  BEVERAGES: 'aaaa0000-0000-4000-8000-000000000007',
  SNACKS: 'aaaa0000-0000-4000-8000-000000000008',
};

const FOODS = {
  DORO_WAT: 'f0000000-0000-4000-8000-000000000001',
  TIBS: 'f0000000-0000-4000-8000-000000000002',
  FUL: 'f0000000-0000-4000-8000-000000000003',
  KINCHE: 'f0000000-0000-4000-8000-000000000004',
  BUNA: 'f0000000-0000-4000-8000-000000000005',
  MANGO_JUICE: 'f0000000-0000-4000-8000-000000000006',
  BAKLAVA: 'f0000000-0000-4000-8000-000000000007',
  RICE_PUDDING: 'f0000000-0000-4000-8000-000000000008',
  COCA_COLA: 'f0000000-0000-4000-8000-000000000009',
  BEER: 'f0000000-0000-4000-8000-000000000010',
  WATER: 'f0000000-0000-4000-8000-000000000011',
  PACKAGED_CHIPS: 'f0000000-0000-4000-8000-000000000012',
  FRESH_JUICE: 'f0000000-0000-4000-8000-000000000013',
};

const TABLES = {
  T01: '10000000-0000-4000-8000-000000000001',
  T02: '10000000-0000-4000-8000-000000000002',
  T03: '10000000-0000-4000-8000-000000000003',
  P01: '10000000-0000-4000-8000-000000000004',
  C01: '10000000-0000-4000-8000-000000000005',
  C02: '10000000-0000-4000-8000-000000000006',
};

const INGREDIENTS = {
  TEFF: 'e0000000-0000-4000-8000-000000000001',
  CHICKEN: 'e0000000-0000-4000-8000-000000000002',
  BEEF: 'e0000000-0000-4000-8000-000000000003',
  BERBERE: 'e0000000-0000-4000-8000-000000000004',
  COFFEE: 'e0000000-0000-4000-8000-000000000005',
  MANGO: 'e0000000-0000-4000-8000-000000000006',
};

// Demo order/item IDs mirrored from the order-service seed (review snapshots).
const DEMO_REVIEWS = [
  {
    id: '90000000-0000-4000-8000-000000000001',
    foodId: FOODS.DORO_WAT,
    orderId: '20000000-0000-4000-8000-000000000001',
    orderItemId: '30000000-0000-4000-8000-000000000001',
    userId: '50000000-0000-4000-8000-000000000001',
    userName: 'Dawit Alemu',
    rating: 5,
    comment: 'The doro wat was rich and perfectly spiced.',
  },
  {
    id: '90000000-0000-4000-8000-000000000002',
    foodId: FOODS.TIBS,
    orderId: '20000000-0000-4000-8000-000000000001',
    orderItemId: '30000000-0000-4000-8000-000000000002',
    userId: '50000000-0000-4000-8000-000000000001',
    userName: 'Dawit Alemu',
    rating: 4,
    comment: 'Tibs arrived hot and tender.',
  },
];

async function main() {
  // Settings (singleton row)
  await prisma.settings.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      name: 'Arif Food',
      phone: '+251 11 551 0001',
      address: 'Bole Road, Addis Ababa',
      currency: 'ETB',
      taxRate: '15.00',
      dineInEnabled: true,
      takeawayEnabled: true,
      deliveryEnabled: true,
      deliveryFee: '50.00',
      cashEnabled: false,
      cardEnabled: false,
      mobileEnabled: true,
      lowStockMinimum: '5',
      maxDeliveryDistanceKm: '15.00',
      minDeliveryOrderAmount: '0.00',
      restaurantLat: '9.005401',
      restaurantLng: '38.763611',
    },
    update: {},
  });

  // Category (8)
  const categories = [
    { id: CATEGORIES.MAINS, name: 'Mains', orderIndex: 1 },
    { id: CATEGORIES.BREAKFAST, name: 'Breakfast', orderIndex: 2 },
    { id: CATEGORIES.DRINKS, name: 'Drinks', orderIndex: 3 },
    { id: CATEGORIES.DESSERTS, name: 'Desserts', orderIndex: 4 },
    { id: CATEGORIES.SOFT_DRINKS, name: 'Soft Drinks', orderIndex: 5 },
    { id: CATEGORIES.ALCOHOLIC_DRINKS, name: 'Alcoholic Drinks', orderIndex: 6 },
    { id: CATEGORIES.BEVERAGES, name: 'Beverages', orderIndex: 7 },
    { id: CATEGORIES.SNACKS, name: 'Snacks', orderIndex: 8 },
  ];
  for (const category of categories) {
    await prisma.category.upsert({ where: { id: category.id }, create: category, update: category });
  }

  // Food (13) — availableQuantity null means unlimited.
  const foods = [
    { id: FOODS.DORO_WAT, name: 'Doro Wat', description: 'Slow-cooked spicy chicken stew with egg.', price: '450.00', categoryId: CATEGORIES.MAINS, availableQuantity: null, fulfillmentType: 'PREPARED' },
    { id: FOODS.TIBS, name: 'Sizzling Tibs', description: 'Sizzling beef tibs with onions and rosemary.', price: '520.00', categoryId: CATEGORIES.MAINS, availableQuantity: 20, fulfillmentType: 'PREPARED' },
    { id: FOODS.FUL, name: 'Ful Medames', description: 'Fava bean stew with berbere and oil.', price: '180.00', categoryId: CATEGORIES.BREAKFAST, availableQuantity: null, fulfillmentType: 'PREPARED' },
    { id: FOODS.KINCHE, name: 'Kinche', description: 'Cracked wheat with spiced butter.', price: '160.00', categoryId: CATEGORIES.BREAKFAST, availableQuantity: 0, fulfillmentType: 'PREPARED' },
    { id: FOODS.BUNA, name: 'Ethiopian Coffee (Buna)', description: 'Traditional jebena coffee.', price: '60.00', categoryId: CATEGORIES.DRINKS, availableQuantity: null, fulfillmentType: 'PREPARED' },
    { id: FOODS.MANGO_JUICE, name: 'Fresh Mango Juice', description: 'Freshly blended mango juice.', price: '120.00', categoryId: CATEGORIES.DRINKS, availableQuantity: 15, fulfillmentType: 'PREPARED' },
    { id: FOODS.BAKLAVA, name: 'Baklava', description: 'Honey and pistachio baklava.', price: '150.00', categoryId: CATEGORIES.DESSERTS, availableQuantity: 10, fulfillmentType: 'PREPARED' },
    { id: FOODS.RICE_PUDDING, name: 'Rice Pudding', description: 'Creamy spiced rice pudding.', price: '130.00', categoryId: CATEGORIES.DESSERTS, availableQuantity: null, fulfillmentType: 'PREPARED' },
    // Ready-to-serve products (bypass kitchen preparation)
    { id: FOODS.COCA_COLA, name: 'Coca-Cola', description: 'Chilled soft drink.', price: '40.00', categoryId: CATEGORIES.SOFT_DRINKS, availableQuantity: 50, fulfillmentType: 'READY_TO_SERVE' },
    { id: FOODS.BEER, name: 'Beer', description: 'Cold bottled beer.', price: '80.00', categoryId: CATEGORIES.ALCOHOLIC_DRINKS, availableQuantity: 30, fulfillmentType: 'READY_TO_SERVE' },
    { id: FOODS.WATER, name: 'Bottled Water', description: 'Still bottled water.', price: '25.00', categoryId: CATEGORIES.BEVERAGES, availableQuantity: 60, fulfillmentType: 'READY_TO_SERVE' },
    { id: FOODS.PACKAGED_CHIPS, name: 'Packaged Chips', description: 'Ready-to-eat packaged chips.', price: '35.00', categoryId: CATEGORIES.SNACKS, availableQuantity: 40, fulfillmentType: 'READY_TO_SERVE' },
    { id: FOODS.FRESH_JUICE, name: 'Fresh Juice', description: 'Freshly squeezed juice (prepared to order).', price: '70.00', categoryId: CATEGORIES.BEVERAGES, availableQuantity: 20, fulfillmentType: 'PREPARED' },
  ];
  for (const food of foods) {
    await prisma.food.upsert({ where: { id: food.id }, create: food, update: food });
  }

  // Ingredient (6) + opening stock movements
  const ingredients = [
    { id: INGREDIENTS.TEFF, name: 'Teff Flour', unit: 'kg', description: 'Stone-ground white teff', stock: '40.000', minimum: '10.000', unitCost: '85.00' },
    { id: INGREDIENTS.CHICKEN, name: 'Chicken', unit: 'kg', description: 'Fresh whole chicken', stock: '3.000', minimum: '5.000', unitCost: '420.00' },
    { id: INGREDIENTS.BEEF, name: 'Beef', unit: 'kg', description: 'Boneless beef cubes', stock: '0.000', minimum: '5.000', unitCost: '650.00' },
    { id: INGREDIENTS.BERBERE, name: 'Berbere Spice', unit: 'kg', description: 'Ethiopian chili blend', stock: '8.000', minimum: '2.000', unitCost: '300.00' },
    { id: INGREDIENTS.COFFEE, name: 'Coffee Beans', unit: 'kg', description: 'Yirgacheffe arabica', stock: '12.000', minimum: '3.000', unitCost: '900.00' },
    { id: INGREDIENTS.MANGO, name: 'Mango', unit: 'pcs', description: 'Ripe mangoes', stock: '25.000', minimum: '10.000', unitCost: '40.00' },
  ];
  for (const ingredient of ingredients) {
    // Ingredients may already exist from seed-inventory.mjs with different
    // UUIDs; skip by name so the two seeds can coexist idempotently.
    const existingIngredient = await prisma.ingredient.findFirst({
      where: { name: { equals: ingredient.name, mode: 'insensitive' } },
    });
    if (existingIngredient) continue;
    await prisma.ingredient.upsert({ where: { id: ingredient.id }, create: ingredient, update: ingredient });
    await prisma.stockMovement.upsert({
      where: { id: `60000000-0000-4000-8000-00000000000${ingredient.id.slice(-1)}` },
      create: {
        id: `60000000-0000-4000-8000-00000000000${ingredient.id.slice(-1)}`,
        ingredientId: ingredient.id,
        type: 'PURCHASE',
        quantityChanged: ingredient.stock,
        previousQuantity: '0',
        newQuantity: ingredient.stock,
        reason: 'Opening stock',
        userName: 'Admin',
      },
      update: {},
    });
  }

  // RestaurantTable (6)
  const tables = [
    { id: TABLES.T01, name: 'T01', seats: 2, status: 'AVAILABLE', section: 'Main Hall' },
    { id: TABLES.T02, name: 'T02', seats: 4, status: 'OCCUPIED', section: 'Main Hall' },
    { id: TABLES.T03, name: 'T03', seats: 6, status: 'AVAILABLE', section: 'Terrace' },
    { id: TABLES.P01, name: 'P01', seats: 4, status: 'RESERVED', section: 'Private' },
    { id: TABLES.C01, name: 'C01', seats: 2, status: 'CLEANING', section: 'Main Hall' },
    { id: TABLES.C02, name: 'C02', seats: 8, status: 'AVAILABLE', section: 'Terrace' },
  ];
  for (const table of tables) {
    await prisma.restaurantTable.upsert({ where: { id: table.id }, create: table, update: table });
  }

  // Reservation (3)
  const now = Date.now();
  const reservations = [
    {
      id: '70000000-0000-4000-8000-000000000001',
      tableId: TABLES.P01,
      customerName: 'Sara Tesfaye',
      customerPhone: '+251911000001',
      partySize: 4,
      reservationAt: new Date(now + 2 * 60 * 60 * 1000),
      durationMinutes: 90,
      status: 'CONFIRMED',
      notes: 'Window seat if possible',
    },
    {
      id: '70000000-0000-4000-8000-000000000002',
      tableId: TABLES.T01,
      customerName: 'Yonas Bekele',
      customerPhone: '+251911000002',
      partySize: 2,
      reservationAt: new Date(now + 26 * 60 * 60 * 1000),
      durationMinutes: 60,
      status: 'PENDING',
    },
    {
      id: '70000000-0000-4000-8000-000000000003',
      tableId: TABLES.T03,
      customerName: 'Meron Alemayehu',
      customerPhone: '+251911000003',
      partySize: 6,
      reservationAt: new Date(now - 60 * 60 * 1000),
      durationMinutes: 120,
      status: 'COMPLETED',
    },
  ];
  for (const reservation of reservations) {
    await prisma.reservation.upsert({ where: { id: reservation.id }, create: reservation, update: reservation });
  }

  // Review (2, approved demo reviews for the seeded completed order)
  for (const review of DEMO_REVIEWS) {
    await prisma.review.upsert({
      where: { id: review.id },
      create: { ...review, status: 'APPROVED' },
      update: { ...review, status: 'APPROVED' },
    });
  }

  console.log('Catalog seed complete: Settings 1, Category 8, Food 13, Ingredient 6, StockMovement 6, RestaurantTable 6, Reservation 3, Review 2');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
