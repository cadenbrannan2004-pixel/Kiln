import {
  type Food,
  type FoodLog,
  foodLogSchema,
  type Macros,
  type Meal,
  mealSchema,
  type MealSummary,
  remaining,
  summarizeDay,
  type Targets,
  targetsForDate,
} from '@kiln/core';
import { and, between, eq, isNull, notExists, sql } from 'drizzle-orm';

import { food, food_log, meal, targets as targetsTable } from '../db/schema';
import { type Db, newSyncFields, now } from './rows';

// No db.transaction(): the expo driver's is sync-only and can't wrap awaited queries. Every row is
// zod-parsed before the first write, so a bad value writes nothing.

export type DayEntry = MealSummary['entries'][number];
export type Day = { meals: MealSummary[]; total: Macros; targets: Targets | undefined; remaining: Macros | undefined };

/**
 * Where food goes: an existing meal, or a new meal started at a local minute of day (0–1439) on a date.
 * A new meal is written together with its first food, so a start the user abandons leaves no row.
 */
export type MealTarget = { meal_id: string } | { date: string; minute_of_day: number };

async function getMeal(db: Db, id: string): Promise<Meal> {
  const [m] = await db.select().from(meal).where(and(eq(meal.id, id), isNull(meal.deleted_at))).limit(1);
  if (!m) throw new Error(`meal ${id} not found`);
  return m;
}

/** The target's meal, and whether it still has to be inserted (parsed, not yet written). */
export async function resolveMeal(db: Db, userId: string, target: MealTarget): Promise<{ meal: Meal; isNew: boolean }> {
  if ('meal_id' in target) return { meal: await getMeal(db, target.meal_id), isNew: false };
  return { meal: mealSchema.parse({ ...newSyncFields(userId), date: target.date, minute_of_day: target.minute_of_day }), isNew: true };
}

/** Writes the meal if it's new, then the logs (one INSERT). */
export async function insertLogs(db: Db, m: { meal: Meal; isNew: boolean }, logs: FoodLog[]): Promise<void> {
  // ponytail: two statements; a crash between them leaves an empty meal, which loadDay doesn't show.
  if (m.isNew) await db.insert(meal).values(m.meal);
  await db.insert(food_log).values(logs);
}

export async function logFood(
  db: Db,
  userId: string,
  target: MealTarget,
  entry: { food_id: string; grams: number },
): Promise<{ log: FoodLog; meal: Meal }> {
  const m = await resolveMeal(db, userId, target);
  const log = foodLogSchema.parse({ ...newSyncFields(userId), date: m.meal.date, meal_id: m.meal.id, ...entry });
  await insertLogs(db, m, [log]);
  return { log, meal: m.meal };
}

/** Soft-deletes the meal once it has no live entries ("no empty meals"). */
async function pruneMeal(db: Db, mealId: string, t: string): Promise<void> {
  const live = db.select({ id: food_log.id }).from(food_log).where(and(eq(food_log.meal_id, mealId), isNull(food_log.deleted_at)));
  await db
    .update(meal)
    .set({ deleted_at: t, updated_at: t })
    .where(and(eq(meal.id, mealId), isNull(meal.deleted_at), notExists(live)));
}

/** Changes grams and/or moves the entry to another live meal on the same date (an emptied meal is deleted). */
export async function updateLog(db: Db, id: string, patch: { grams?: number; meal_id?: string }): Promise<FoodLog> {
  const [current] = await db.select().from(food_log).where(and(eq(food_log.id, id), isNull(food_log.deleted_at))).limit(1);
  if (!current) throw new Error(`food_log ${id} not found`);
  if (patch.meal_id !== undefined && patch.meal_id !== current.meal_id) {
    const to = await getMeal(db, patch.meal_id);
    if (to.date !== current.date) throw new Error(`meal ${to.id} is on ${to.date}, not ${current.date}`);
  }
  const row = foodLogSchema.parse({ ...current, ...patch, updated_at: now() });
  await db.update(food_log).set(row).where(eq(food_log.id, id));
  if (row.meal_id !== current.meal_id) await pruneMeal(db, current.meal_id, row.updated_at);
  return row;
}

/** Soft-deletes the entry, and its meal if that was the last entry. */
export async function deleteLog(db: Db, id: string): Promise<void> {
  const [current] = await db.select().from(food_log).where(and(eq(food_log.id, id), isNull(food_log.deleted_at))).limit(1);
  if (!current) return;
  const t = now();
  await db.update(food_log).set({ deleted_at: t, updated_at: t }).where(eq(food_log.id, id));
  await pruneMeal(db, current.meal_id, t);
}

/** Moves a meal's start time on its date; loadDay re-sorts and renumbers. */
export async function retimeMeal(db: Db, id: string, minute_of_day: number): Promise<Meal> {
  const row = mealSchema.parse({ ...(await getMeal(db, id)), minute_of_day, updated_at: now() });
  await db.update(meal).set(row).where(eq(meal.id, id));
  return row;
}

/** Soft-deletes the meal and every entry in it. */
export async function deleteMeal(db: Db, id: string): Promise<void> {
  const t = now();
  await db.update(food_log).set({ deleted_at: t, updated_at: t }).where(and(eq(food_log.meal_id, id), isNull(food_log.deleted_at)));
  await db.update(meal).set({ deleted_at: t, updated_at: t }).where(and(eq(meal.id, id), isNull(meal.deleted_at)));
}

/** One day's numbered meals (core summarizeDay) with the day total, targets and remaining. */
export async function loadDay(db: Db, date: string): Promise<Day> {
  const rows = await db
    .select({ log: food_log, food })
    .from(food_log)
    .leftJoin(food, eq(food.id, food_log.food_id)) // deleted foods included: history stays right
    .where(and(eq(food_log.date, date), isNull(food_log.deleted_at)));
  const meals = await db.select().from(meal).where(eq(meal.date, date)); // deleted too: core skips their logs
  const foods = new Map(rows.flatMap((r) => (r.food ? [[r.food.id, r.food as Food] as const] : [])));
  const { total, meals: summaries } = summarizeDay(meals, rows.map((r) => r.log), foods, date); // throws on a sync bug

  const targetRows = (await db.select().from(targetsTable).where(isNull(targetsTable.deleted_at))) as Targets[];
  const targets = targetsForDate(targetRows, date);
  return { meals: summaries, total, targets, remaining: targets && remaining(total, targets) };
}

/** Meals with at least one live entry, per date in [from, to] (inclusive); dates without one are absent. */
export async function mealActivityByDay(db: Db, from: string, to: string): Promise<Record<string, number>> {
  const rows = await db
    .select({ date: meal.date, meals: sql<number>`count(distinct ${meal.id})` })
    .from(meal)
    .innerJoin(food_log, and(eq(food_log.meal_id, meal.id), isNull(food_log.deleted_at)))
    .where(and(isNull(meal.deleted_at), between(meal.date, from, to)))
    .groupBy(meal.date);
  return Object.fromEntries(rows.map((r) => [r.date, Number(r.meals)]));
}
