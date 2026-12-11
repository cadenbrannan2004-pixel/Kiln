import {
  dailyTotals,
  entryMacros,
  type Food,
  type FoodLog,
  foodLogSchema,
  type Macros,
  remaining,
  type Slot,
  slotSchema,
  type Targets,
  targetsForDate,
} from '@kiln/core';
import { and, asc, eq, isNull } from 'drizzle-orm';

import { food, food_log, targets as targetsTable } from '../db/schema';
import { type Db, newSyncFields, now } from './rows';

// Rows were zod-parsed on the way in; reads only narrow the enum types.
const asLog = (r: typeof food_log.$inferSelect) => r as FoodLog;

export type DayEntry = { log: FoodLog; food: Food; macros: Macros };
export type Day = {
  entries: DayEntry[];
  totals: ReturnType<typeof dailyTotals>;
  targets: Targets | undefined;
  remaining: Macros | undefined;
};

export async function logFood(
  db: Db,
  userId: string,
  entry: { date: string; slot: Slot; food_id: string; grams: number },
): Promise<FoodLog> {
  const row = foodLogSchema.parse({ ...entry, ...newSyncFields(userId) });
  await db.insert(food_log).values(row);
  return row;
}

export async function updateLog(db: Db, id: string, patch: { grams?: number; slot?: Slot }): Promise<FoodLog> {
  const [current] = await db.select().from(food_log).where(eq(food_log.id, id)).limit(1);
  if (!current) throw new Error(`food_log ${id} not found`);
  const row = foodLogSchema.parse({ ...current, ...patch, updated_at: now() });
  await db.update(food_log).set(row).where(eq(food_log.id, id));
  return row;
}

export async function deleteLog(db: Db, id: string): Promise<void> {
  const t = now();
  await db.update(food_log).set({ deleted_at: t, updated_at: t }).where(eq(food_log.id, id));
}

/** One day's entries (by slot, then updated_at) with core totals, targets and remaining. */
export async function loadDay(db: Db, date: string): Promise<Day> {
  const rows = await db
    .select({ log: food_log, food })
    .from(food_log)
    .leftJoin(food, eq(food.id, food_log.food_id)) // deleted foods included: history stays right
    .where(and(eq(food_log.date, date), isNull(food_log.deleted_at)))
    .orderBy(asc(food_log.updated_at));
  const logs = rows.map((r) => asLog(r.log));
  const foods = new Map(rows.flatMap((r) => (r.food ? [[r.food.id, r.food as Food] as const] : [])));
  const totals = dailyTotals(logs, foods, date); // throws on a missing food (a sync bug)

  const slotOrder = slotSchema.options;
  const entries = logs
    .map((log) => {
      const f = foods.get(log.food_id)!;
      return { log, food: f, macros: entryMacros(f, log.grams) };
    })
    .sort((a, b) => slotOrder.indexOf(a.log.slot) - slotOrder.indexOf(b.log.slot)); // stable: keeps updated_at order

  const targetRows = (await db.select().from(targetsTable).where(isNull(targetsTable.deleted_at))) as Targets[];
  const targets = targetsForDate(targetRows, date);
  return { entries, totals, targets, remaining: targets && remaining(totals.total, targets) };
}
