import type { NewFood } from '@kiln/core';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it, vi } from 'vitest';

import { food_log, meal, targets } from '../db/schema';
import { deleteFood, saveFood } from './foods';
import { deleteLog, deleteMeal, loadDay, logFood, mealActivityByDay, retimeMeal, updateLog } from './log';
import { type Db, newSyncFields } from './rows';
import { testDb } from './test-db';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const f200: NewFood = {
  source: 'custom',
  source_id: null,
  name: 'Test food',
  brand: null,
  serving_g: null,
  kcal_100g: 200,
  protein_100g: 10,
  carbs_100g: 20,
  fat_100g: 5,
};
const day = '2026-12-11';
const tick = () => new Promise((r) => setTimeout(r, 2));

let db: Db;
let foodId: string;
beforeEach(async () => {
  db = testDb();
  foodId = (await saveFood(db, user, f200)).id;
});

const at = (minute_of_day: number, date = day) => ({ date, minute_of_day });
const live = async () => (await db.select().from(meal)).filter((m) => m.deleted_at === null).map((m) => m.id);

it('logFood starts a meal with its first food, or adds to an existing one', async () => {
  const first = await logFood(db, user, at(480), { food_id: foodId, grams: 50 });
  expect(first.meal).toMatchObject({ user_id: user, date: day, minute_of_day: 480, deleted_at: null });
  expect(first.log).toMatchObject({ date: day, meal_id: first.meal.id, food_id: foodId, grams: 50 });
  const second = await logFood(db, user, { meal_id: first.meal.id }, { food_id: foodId, grams: 25 });
  expect(second.meal).toEqual(first.meal);
  expect(await db.select().from(meal)).toHaveLength(1);
  expect((await db.select().from(food_log)).map((l) => l.meal_id)).toEqual([first.meal.id, first.meal.id]);
});

it('a bad start writes nothing: no empty meal is left behind', async () => {
  await expect(logFood(db, user, at(1440), { food_id: foodId, grams: 50 })).rejects.toThrow();
  await expect(logFood(db, user, at(480), { food_id: foodId, grams: 0 })).rejects.toThrow();
  await expect(logFood(db, user, at(480, '2026-12-11T08:00'), { food_id: foodId, grams: 50 })).rejects.toThrow();
  await expect(logFood(db, user, { meal_id: crypto.randomUUID() }, { food_id: foodId, grams: 50 })).rejects.toThrow('not found');
  expect(await db.select().from(meal)).toEqual([]);
  expect(await db.select().from(food_log)).toEqual([]);
});

it('loadDay numbers the day\'s meals by start time with subtotals, skipping other days and deleted entries', async () => {
  const dinner = await logFood(db, user, at(1110), { food_id: foodId, grams: 50 });
  await tick();
  const lunch = await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  const gone = await logFood(db, user, { meal_id: lunch.meal.id }, { food_id: foodId, grams: 999 });
  await deleteLog(db, gone.log.id);
  await logFood(db, user, at(750, '2026-12-10'), { food_id: foodId, grams: 100 });

  const d = await loadDay(db, day);
  expect(d.meals.map((m) => [m.number, m.meal.id, m.entries.map((e) => e.log.id)])).toEqual([
    [1, lunch.meal.id, [lunch.log.id]],
    [2, dinner.meal.id, [dinner.log.id]],
  ]);
  expect(d.meals[0]!.subtotal).toEqual({ kcal: 300, protein_g: 15, carbs_g: 30, fat_g: 7.5 });
  expect(d.total).toEqual({ kcal: 400, protein_g: 20, carbs_g: 40, fat_g: 10 });
  expect(d.targets).toBeUndefined();
  expect(d.remaining).toBeUndefined();
  expect((await loadDay(db, '2026-12-09')).meals).toEqual([]);
});

it('loadDay applies the targets in effect', async () => {
  await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  const t = { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 70 };
  await db.insert(targets).values({ ...newSyncFields(user), effective_from: '2026-12-01', ...t });
  await db.insert(targets).values({ ...newSyncFields(user), effective_from: '2026-12-20', ...t, kcal: 9999 }); // future
  const d = await loadDay(db, day);
  expect(d.targets).toMatchObject({ effective_from: '2026-12-01', ...t });
  expect(d.remaining).toEqual({ kcal: 1700, protein_g: 135, carbs_g: 170, fat_g: 62.5 });
});

it('a deleted food still shows in its old logs', async () => {
  await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  await deleteFood(db, foodId);
  const d = await loadDay(db, day);
  expect(d.meals[0]!.entries[0]!.food.deleted_at).not.toBeNull();
  expect(d.total.kcal).toBe(300);
});

it('updateLog changes grams and bumps updated_at; bad values throw and write nothing', async () => {
  const { log: a } = await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  await tick();
  const b = await updateLog(db, a.id, { grams: 100 });
  expect(b).toMatchObject({ id: a.id, grams: 100, meal_id: a.meal_id });
  expect(b.updated_at > a.updated_at).toBe(true);

  await expect(updateLog(db, a.id, { grams: 0 })).rejects.toThrow();
  await expect(updateLog(db, crypto.randomUUID(), { grams: 1 })).rejects.toThrow('not found');
  expect(await db.select().from(food_log)).toEqual([b]);
});

it('updateLog moves an entry to another meal on the same day and deletes the meal it emptied', async () => {
  const lunch = await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  const dinner = await logFood(db, user, at(1110), { food_id: foodId, grams: 50 });
  const moved = await updateLog(db, lunch.log.id, { meal_id: dinner.meal.id });
  expect(moved.meal_id).toBe(dinner.meal.id);
  expect(await live()).toEqual([dinner.meal.id]);
  const [old] = await db.select().from(meal).where(eq(meal.id, lunch.meal.id));
  expect(old!.deleted_at).toBe(moved.updated_at);
  expect((await loadDay(db, day)).meals.map((m) => m.entries.length)).toEqual([2]);
});

it('updateLog will not move an entry to another day or a deleted meal, and a same-meal patch keeps the meal', async () => {
  const today = await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  const keep = await logFood(db, user, { meal_id: today.meal.id }, { food_id: foodId, grams: 10 });
  const other = await logFood(db, user, at(750, '2026-12-10'), { food_id: foodId, grams: 100 });
  await expect(updateLog(db, today.log.id, { meal_id: other.meal.id })).rejects.toThrow('is on 2026-12-10');
  const gone = await logFood(db, user, at(900), { food_id: foodId, grams: 5 });
  await deleteMeal(db, gone.meal.id);
  await expect(updateLog(db, today.log.id, { meal_id: gone.meal.id })).rejects.toThrow('not found');
  expect((await updateLog(db, today.log.id, { meal_id: today.meal.id, grams: 1 })).meal_id).toBe(today.meal.id);
  await updateLog(db, keep.log.id, { meal_id: today.meal.id });
  expect(await live()).toContain(today.meal.id);
});

it('deleteLog bumps updated_at and deletes the meal only with its last entry', async () => {
  const a = await logFood(db, user, at(750), { food_id: foodId, grams: 150 });
  const b = await logFood(db, user, { meal_id: a.meal.id }, { food_id: foodId, grams: 20 });
  await tick();
  await deleteLog(db, a.log.id);
  const [row] = await db.select().from(food_log).where(eq(food_log.id, a.log.id));
  expect(row!.deleted_at).toBe(row!.updated_at);
  expect(row!.updated_at > a.log.updated_at).toBe(true);
  expect(await live()).toEqual([a.meal.id]);
  await deleteLog(db, b.log.id);
  await deleteLog(db, b.log.id); // already gone: no-op
  expect(await live()).toEqual([]);
  expect((await loadDay(db, day)).meals).toEqual([]);
  await expect(updateLog(db, a.log.id, { grams: 1 })).rejects.toThrow('not found');
});

it('retimeMeal re-sorts and renumbers; it validates the minute', async () => {
  const early = await logFood(db, user, at(480), { food_id: foodId, grams: 10 });
  const late = await logFood(db, user, at(1110), { food_id: foodId, grams: 20 });
  await tick();
  const moved = await retimeMeal(db, early.meal.id, 1200);
  expect(moved.updated_at > early.meal.updated_at).toBe(true);
  expect((await loadDay(db, day)).meals.map((m) => [m.number, m.meal.id])).toEqual([[1, late.meal.id], [2, early.meal.id]]);
  await expect(retimeMeal(db, early.meal.id, 1440)).rejects.toThrow();
  await expect(retimeMeal(db, early.meal.id, -1)).rejects.toThrow();
  await expect(retimeMeal(db, crypto.randomUUID(), 600)).rejects.toThrow('not found');
  const [row] = await db.select().from(meal).where(eq(meal.id, early.meal.id));
  expect(row!.minute_of_day).toBe(1200);
});

it('deleteMeal deletes the meal and all its entries, and leaves other meals alone', async () => {
  const a = await logFood(db, user, at(480), { food_id: foodId, grams: 10 });
  await logFood(db, user, { meal_id: a.meal.id }, { food_id: foodId, grams: 20 });
  const b = await logFood(db, user, at(1110), { food_id: foodId, grams: 30 });
  await deleteMeal(db, a.meal.id);
  expect(await live()).toEqual([b.meal.id]);
  expect((await db.select().from(food_log)).filter((l) => l.deleted_at === null).map((l) => l.id)).toEqual([b.log.id]);
  const d = await loadDay(db, day);
  expect(d.meals.map((m) => [m.number, m.meal.id])).toEqual([[1, b.meal.id]]);
  expect(d.total.kcal).toBe(60);
});

it('mealActivityByDay counts live meals with a live entry per date, inclusive of both ends', async () => {
  expect(await mealActivityByDay(db, '2026-12-01', '2026-12-31')).toEqual({}); // empty db
  const log = (date: string, minute: number, grams = 50) => logFood(db, user, at(minute, date), { food_id: foodId, grams });
  const breakfast = await log('2026-12-10', 480);
  await logFood(db, user, { meal_id: breakfast.meal.id }, { food_id: foodId, grams: 20 }); // 2 entries, still 1 meal
  await log('2026-12-10', 750);
  await log('2026-12-10', 1110);
  await log('2026-12-12', 480);
  const emptied = await log('2026-12-12', 750);
  await deleteLog(db, emptied.log.id); // its meal goes with it
  const dropped = await log('2026-12-13', 480);
  await deleteMeal(db, dropped.meal.id);
  await log('2026-12-09', 480); // before the range
  await log('2026-12-14', 480); // after it
  expect(await mealActivityByDay(db, '2026-12-10', '2026-12-13')).toEqual({ '2026-12-10': 3, '2026-12-12': 1 });
  expect(await mealActivityByDay(db, '2026-12-09', '2026-12-14')).toMatchObject({ '2026-12-09': 1, '2026-12-14': 1 });
});
