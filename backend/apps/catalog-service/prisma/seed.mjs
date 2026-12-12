// Catalog Service seed — idempotent demo data (>=3 rows per business table).
// Run: node scripts/seed-catalog.mjs   (or: npm.cmd run seed:catalog)
// Constants (branch/food IDs) are duplicated as literals in the order-service
// seed as denormalized snapshots; services never import each other's clients.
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

// --- Fixed demo IDs (keep in sync with order-service seed) ------------------
const BRANCHES = {
  MAIN: '11111111-1111-4111-8111-111111111111',
  PIASSA: '22222222-2222-4222-8222-222222222222',
  CMC: '33333333-3333-4333-8333-333333333333',
};

const CATEGORIES = {
  MAINS: 'aaaa0000-0000-4000-8000-000000000001',
  BREAKFAST: 'aaaa0000-0000-4000-8000-000000000002',
  DRINKS: 'aaaa0000-0000-4000-8000-000000000003',
  DESSERTS: 'aaaa0000-0000-4000-8000-000000000004',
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
};

async function main() {
  // Branch (3)
  const branches = [
    { id: BRANCHES.MAIN, name: 'Main Branch', address: 'Bole Road, Addis Ababa', phone: '+251 11 551 0001' },
    { id: BRANCHES.PIASSA, name: 'Piassa Branch', address: 'Piassa, Addis Ababa', phone: '+251 11 551 0002' },
    { id: BRANCHES.CMC, name: 'CMC Branch', address: 'CMC, Addis Ababa', phone: '+251 11 551 0003' },
  ];
  for (const branch of branches) {
    await prisma.branch.upsert({ where: { id: branch.id }, create: branch, update: branch });
  }

  // Category (4)
  const categories = [
    { id: CATEGORIES.MAINS, name: 'Mains', orderIndex: 1 },
    { id: CATEGORIES.BREAKFAST, name: 'Breakfast', orderIndex: 2 },
    { id: CATEGORIES.DRINKS, name: 'Drinks', orderIndex: 3 },
    { id: CATEGORIES.DESSERTS, name: 'Desserts', orderIndex: 4 },
  ];
  for (const category of categories) {
    await prisma.category.upsert({ where: { id: category.id }, create: category, update: category });
  }

  // Food (8) — prices are global base prices; branch overrides live below.
  const foods = [
    { id: FOODS.DORO_WAT, name: 'Doro Wat', description: 'Spicy chicken stew with berbere sauce and boiled eggs, served with injera.', price: '450.00', categoryId: CATEGORIES.MAINS, isAvailable: true },
    { id: FOODS.TIBS, name: 'Sizzling Tibs', description: 'Sizzling beef cubes with onions, peppers and rosemary.', price: '520.00', categoryId: CATEGORIES.MAINS, isAvailable: true },
    { id: FOODS.FUL, name: 'Ful Medames', description: 'Slow-cooked fava beans with tomato, onion and green pepper.', price: '180.00', categoryId: CATEGORIES.BREAKFAST, isAvailable: true },
    { id: FOODS.KINCHE, name: 'Kinche', description: 'Cracked wheat porridge with spiced clarified butter.', price: '160.00', categoryId: CATEGORIES.BREAKFAST, isAvailable: true },
    { id: FOODS.BUNA, name: 'Ethiopian Coffee (Buna)', description: 'Traditional buna brewed in a jebena, served with popcorn.', price: '60.00', categoryId: CATEGORIES.DRINKS, isAvailable: true },
    { id: FOODS.MANGO_JUICE, name: 'Fresh Mango Juice', description: 'Freshly blended mango juice. Seasonal availability.', price: '120.00', categoryId: CATEGORIES.DRINKS, isAvailable: false },
    { id: FOODS.BAKLAVA, name: 'Baklava', description: 'Honey and pistachio layered pastry.', price: '150.00', categoryId: CATEGORIES.DESSERTS, isAvailable: true },
    { id: FOODS.RICE_PUDDING, name: 'Rice Pudding', description: 'Creamy rice pudding with cinnamon.', price: '130.00', categoryId: CATEGORIES.DESSERTS, isAvailable: true },
  ];
  for (const food of foods) {
    await prisma.food.upsert({ where: { id: food.id }, create: food, update: food });
  }

  // BranchFoodOverride (6) — unique per (foodId, branchId).
  const overrides = [
    { foodId: FOODS.DORO_WAT, branchId: BRANCHES.MAIN, price: '480.00', isManuallyAvailable: true, isStockOut: false },
    { foodId: FOODS.TIBS, branchId: BRANCHES.MAIN, price: null, isManuallyAvailable: false, isStockOut: false },
    { foodId: FOODS.BUNA, branchId: BRANCHES.MAIN, price: '50.00', isManuallyAvailable: true, isStockOut: false },
    { foodId: FOODS.DORO_WAT, branchId: BRANCHES.PIASSA, price: null, isManuallyAvailable: true, isStockOut: true },
    { foodId: FOODS.MANGO_JUICE, branchId: BRANCHES.PIASSA, price: '140.00', isManuallyAvailable: false, isStockOut: false },
    { foodId: FOODS.FUL, branchId: BRANCHES.CMC, price: '200.00', isManuallyAvailable: true, isStockOut: false },
  ];
  for (const override of overrides) {
    await prisma.branchFoodOverride.upsert({
      where: { foodId_branchId: { foodId: override.foodId, branchId: override.branchId } },
      create: override,
      update: override,
    });
  }

  // BranchSettings (3) — unique per branchId.
  const branchSettings = [
    { branchId: BRANCHES.MAIN, taxRate: '15.00', deliveryFee: '50.00', cashEnabled: true, cardEnabled: true, mobileEnabled: true },
    { branchId: BRANCHES.PIASSA, taxRate: '15.00', deliveryFee: '80.00', cashEnabled: true, cardEnabled: false, mobileEnabled: true },
    { branchId: BRANCHES.CMC, taxRate: '15.00', deliveryFee: '65.00', cashEnabled: false, cardEnabled: true, mobileEnabled: true },
  ];
  for (const settings of branchSettings) {
    await prisma.branchSettings.upsert({
      where: { branchId: settings.branchId },
      create: settings,
      update: settings,
    });
  }

  // Settings — singleton row (id "default"); only one row can ever exist.
  const settings = {
    id: 'default',
    name: 'Arif Food',
    phone: '+251 11 551 0000',
    address: 'Bole, Addis Ababa',
    currency: 'ETB',
    taxRate: '15.00',
    dineInEnabled: true,
    takeawayEnabled: true,
    deliveryEnabled: true,
    deliveryFee: '50.00',
    cashEnabled: true,
    cardEnabled: true,
    mobileEnabled: true,
    lowStockMinimum: '5.000',
    maxDeliveryDistanceKm: '15.00',
    minDeliveryOrderAmount: '0.00',
    restaurantLat: '9.005401',
    restaurantLng: '38.763611',
  };
  await prisma.settings.upsert({ where: { id: settings.id }, create: settings, update: settings });

  const counts = {
    Branch: await prisma.branch.count(),
    Category: await prisma.category.count(),
    Food: await prisma.food.count(),
    BranchFoodOverride: await prisma.branchFoodOverride.count(),
    BranchSettings: await prisma.branchSettings.count(),
    Settings: await prisma.settings.count(),
  };
  console.log('Catalog seed complete:', counts);
}

main()
  .catch((error) => {
    console.error('Catalog seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
