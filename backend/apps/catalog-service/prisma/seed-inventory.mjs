/**
 * Seed inventory (Ingredient table in catalog schema).
 * Run from: backend/apps/catalog-service
 *   node prisma/seed-inventory.mjs
 */
import pg from 'pg';

const connectionString = process.env.DATABASE_URL ||
  'postgresql://postgres:devpostgres@localhost:5433/restaurant_ordering';

const client = new pg.Client({ connectionString });

const ingredients = [
  { name: 'Chicken', unit: 'kg', stock: 20, minimum: 5, unitCost: 180 },
  { name: 'Beef', unit: 'kg', stock: 15, minimum: 4, unitCost: 350 },
  { name: 'Lamb', unit: 'kg', stock: 10, minimum: 3, unitCost: 420 },
  { name: 'Berbere Spice', unit: 'kg', stock: 8, minimum: 1, unitCost: 90 },
  { name: 'Niter Kibbeh', unit: 'kg', stock: 6, minimum: 1, unitCost: 120 },
  { name: 'Injera Flour (Teff)', unit: 'kg', stock: 50, minimum: 10, unitCost: 40 },
  { name: 'Wheat Flour', unit: 'kg', stock: 40, minimum: 8, unitCost: 25 },
  { name: 'Onions', unit: 'kg', stock: 30, minimum: 5, unitCost: 15 },
  { name: 'Tomatoes', unit: 'kg', stock: 25, minimum: 5, unitCost: 20 },
  { name: 'Garlic', unit: 'kg', stock: 5, minimum: 1, unitCost: 60 },
  { name: 'Ginger', unit: 'kg', stock: 3, minimum: 0.5, unitCost: 80 },
  { name: 'Cooking Oil', unit: 'litre', stock: 20, minimum: 4, unitCost: 70 },
  { name: 'Salt', unit: 'kg', stock: 10, minimum: 2, unitCost: 10 },
  { name: 'Sugar', unit: 'kg', stock: 12, minimum: 2, unitCost: 30 },
  { name: 'Lentils (Misir)', unit: 'kg', stock: 18, minimum: 4, unitCost: 35 },
  { name: 'Chickpeas (Shiro)', unit: 'kg', stock: 14, minimum: 3, unitCost: 45 },
  { name: 'Rice', unit: 'kg', stock: 35, minimum: 8, unitCost: 50 },
  { name: 'Pasta', unit: 'kg', stock: 20, minimum: 4, unitCost: 40 },
  { name: 'Eggs', unit: 'piece', stock: 120, minimum: 24, unitCost: 7 },
  { name: 'Milk', unit: 'litre', stock: 15, minimum: 4, unitCost: 25 },
  { name: 'Butter', unit: 'kg', stock: 5, minimum: 1, unitCost: 200 },
  { name: 'Cheese', unit: 'kg', stock: 4, minimum: 1, unitCost: 280 },
  { name: 'Potatoes', unit: 'kg', stock: 30, minimum: 6, unitCost: 18 },
  { name: 'Cabbage', unit: 'kg', stock: 20, minimum: 4, unitCost: 12 },
  { name: 'Carrots', unit: 'kg', stock: 15, minimum: 3, unitCost: 14 },
  { name: 'Green Peppers', unit: 'kg', stock: 8, minimum: 2, unitCost: 30 },
  { name: 'Lemon', unit: 'kg', stock: 5, minimum: 1, unitCost: 25 },
  { name: 'Coffee Beans', unit: 'kg', stock: 10, minimum: 2, unitCost: 150 },
  { name: 'Tea Leaves', unit: 'kg', stock: 4, minimum: 0.5, unitCost: 120 },
  { name: 'Soft Drink Cans', unit: 'piece', stock: 48, minimum: 12, unitCost: 25 },
  { name: 'Water Bottles (500ml)', unit: 'piece', stock: 100, minimum: 24, unitCost: 8 },
  { name: 'Cardamom', unit: 'kg', stock: 1, minimum: 0.2, unitCost: 500 },
  { name: 'Turmeric', unit: 'kg', stock: 2, minimum: 0.5, unitCost: 80 },
  { name: 'Cumin', unit: 'kg', stock: 2, minimum: 0.5, unitCost: 90 },
  { name: 'Fenugreek', unit: 'kg', stock: 1.5, minimum: 0.3, unitCost: 70 },
];

await client.connect();
let inserted = 0;
let skipped = 0;

for (const item of ingredients) {
  const exists = await client.query(
    'SELECT id FROM catalog."Ingredient" WHERE lower(name) = lower($1)',
    [item.name]
  );
  if (exists.rows.length > 0) {
    skipped++;
    continue;
  }
  await client.query(
    `INSERT INTO catalog."Ingredient" (id, name, unit, stock, minimum, "unitCost", "isActive", "createdAt", "updatedAt")
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, now(), now())`,
    [item.name, item.unit, item.stock, item.minimum, item.unitCost]
  );
  inserted++;
}

await client.end();
process.stdout.write(`Done: ${inserted} inserted, ${skipped} already existed.\n`);
