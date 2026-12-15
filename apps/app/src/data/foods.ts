import { type Food, foodSchema, type FoodSource, type NewFood, rankFoodResults } from '@kiln/core';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';

import { food, food_log } from '../db/schema';
import { FOOD_SEED } from './foodSeed';
import { type Db, localDate, newSyncFields, now } from './rows';

// Every row was zod-parsed on the way in (here or by sync), so reads only narrow the enum types.
const asFood = (r: typeof food.$inferSelect) => r as Food;

/** Fixed so re-seeding on any device writes identical rows (last-write-wins never sees a change). */
const SEED_UPDATED_AT = '2026-12-15T00:00:00.000Z';

/** Inserts the shared everyday foods (`user_id: null`); rows already there (by id) are left alone. */
export async function seedCommonFoods(db: Db): Promise<void> {
  const rows = FOOD_SEED.map(({ slug, ...f }) =>
    foodSchema.parse({ ...f, source: 'usda', source_id: `seed:${slug}`, brand: null, user_id: null, updated_at: SEED_UPDATED_AT, deleted_at: null }),
  );
  await db.insert(food).values(rows).onConflictDoNothing();
}

export type FoodPatch = Partial<
  Pick<NewFood, 'name' | 'brand' | 'serving_g' | 'kcal_100g' | 'protein_100g' | 'carbs_100g' | 'fat_100g'>
>;

/** Insert a food, or return the saved row with the same source + source_id (a rescanned barcode works offline). */
export async function saveFood(db: Db, userId: string, f: NewFood): Promise<Food> {
  if (f.source_id !== null) {
    const existing = await findFoodBySource(db, f.source, f.source_id);
    if (existing) return existing;
  }
  const row = foodSchema.parse({ ...f, ...newSyncFields(userId) });
  await db.insert(food).values(row);
  return row;
}

export async function updateFood(db: Db, id: string, patch: FoodPatch): Promise<Food> {
  const current = await getFood(db, id);
  if (!current) throw new Error(`food ${id} not found`);
  const row = foodSchema.parse({ ...current, ...patch, updated_at: now() });
  await db.update(food).set(row).where(eq(food.id, id));
  return row;
}

export async function deleteFood(db: Db, id: string): Promise<void> {
  const t = now();
  await db.update(food).set({ deleted_at: t, updated_at: t }).where(eq(food.id, id));
}

/** Deleted rows included: old logs still need their food. */
export async function getFood(db: Db, id: string): Promise<Food | undefined> {
  const [r] = await db.select().from(food).where(eq(food.id, id)).limit(1);
  return r && asFood(r);
}

export async function findFoodBySource(db: Db, source: FoodSource, sourceId: string): Promise<Food | undefined> {
  const [r] = await db
    .select()
    .from(food)
    .where(and(eq(food.source, source), eq(food.source_id, sourceId), isNull(food.deleted_at)))
    .limit(1);
  return r && asFood(r);
}

const lastLogged = sql`max(${food_log.updated_at})`;

// ponytail: ranks every saved food in JS on each keystroke; fine for thousands of rows, add an FTS index past that.
/** Saved and seed foods matching every word of `q` (name or brand, prefix, plurals folded), best match first
 * (`rankFoodResults`); equal matches go most-logged in the last 30 days first, then most recent, then name. */
export async function searchLocalFoods(db: Db, q: string, limit = 20): Promise<Food[]> {
  const recentCount = sql`count(case when ${food_log.date} >= ${localDate(30)} then 1 end)`;
  const rows = await db
    .select({ food })
    .from(food)
    .leftJoin(food_log, and(eq(food_log.food_id, food.id), isNull(food_log.deleted_at)))
    .where(isNull(food.deleted_at))
    .groupBy(food.id)
    .orderBy(desc(recentCount), desc(lastLogged), asc(food.name));
  return rankFoodResults(rows.map((r) => asFood(r.food)), q, { limit });
}

/** Foods by their latest non-deleted log, newest first. */
export async function recentFoods(db: Db, limit = 10): Promise<Food[]> {
  const rows = await db
    .select({ food })
    .from(food)
    .innerJoin(food_log, and(eq(food_log.food_id, food.id), isNull(food_log.deleted_at)))
    .where(isNull(food.deleted_at))
    .groupBy(food.id)
    .orderBy(desc(lastLogged))
    .limit(limit);
  return rows.map((r) => asFood(r.food));
}
