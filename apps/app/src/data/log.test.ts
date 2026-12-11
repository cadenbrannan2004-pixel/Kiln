import type { NewFood } from '@kiln/core';
import { beforeEach, expect, it, vi } from 'vitest';

import { food_log, targets } from '../db/schema';
import { deleteFood, saveFood } from './foods';
import { deleteLog, loadDay, logFood, updateLog } from './log';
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

it('loadDay totals one day of non-deleted logs, entries by slot then time', async () => {
  const dinner = await logFood(db, user, { date: day, slot: 'dinner', food_id: foodId, grams: 50 });
  await tick();
  const lunch = await logFood(db, user, { date: day, slot: 'lunch', food_id: foodId, grams: 150 });
  const gone = await logFood(db, user, { date: day, slot: 'lunch', food_id: foodId, grams: 999 });
  await deleteLog(db, gone.id);
  await logFood(db, user, { date: '2026-12-10', slot: 'lunch', food_id: foodId, grams: 100 });

  const d = await loadDay(db, day);
  expect(d.entries.map((e) => e.log.id)).toEqual([lunch.id, dinner.id]);
  expect(d.entries[0]!.macros).toEqual({ kcal: 300, protein_g: 15, carbs_g: 30, fat_g: 7.5 });
  expect(d.totals.bySlot.lunch).toEqual({ kcal: 300, protein_g: 15, carbs_g: 30, fat_g: 7.5 });
  expect(d.totals.total).toEqual({ kcal: 400, protein_g: 20, carbs_g: 40, fat_g: 10 });
  expect(d.targets).toBeUndefined();
  expect(d.remaining).toBeUndefined();
});

it('loadDay applies the targets in effect', async () => {
  await logFood(db, user, { date: day, slot: 'lunch', food_id: foodId, grams: 150 });
  const t = { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 70 };
  await db.insert(targets).values({ ...newSyncFields(user), effective_from: '2026-12-01', ...t });
  await db.insert(targets).values({ ...newSyncFields(user), effective_from: '2026-12-20', ...t, kcal: 9999 }); // future
  const d = await loadDay(db, day);
  expect(d.targets).toMatchObject({ effective_from: '2026-12-01', ...t });
  expect(d.remaining).toEqual({ kcal: 1700, protein_g: 135, carbs_g: 170, fat_g: 62.5 });
});

it('a deleted food still shows in its old logs', async () => {
  await logFood(db, user, { date: day, slot: 'lunch', food_id: foodId, grams: 150 });
  await deleteFood(db, foodId);
  const d = await loadDay(db, day);
  expect(d.entries[0]!.food.deleted_at).not.toBeNull();
  expect(d.totals.total.kcal).toBe(300);
});

it('updateLog and deleteLog bump updated_at; bad values throw and write nothing', async () => {
  const a = await logFood(db, user, { date: day, slot: 'lunch', food_id: foodId, grams: 150 });
  await tick();
  const b = await updateLog(db, a.id, { grams: 100, slot: 'dinner' });
  expect(b).toMatchObject({ id: a.id, grams: 100, slot: 'dinner' });
  expect(b.updated_at > a.updated_at).toBe(true);

  await expect(updateLog(db, a.id, { grams: 0 })).rejects.toThrow();
  await expect(logFood(db, user, { date: day, slot: 'lunch', food_id: foodId, grams: 0 })).rejects.toThrow();
  await expect(updateLog(db, crypto.randomUUID(), { grams: 1 })).rejects.toThrow('not found');
  expect(await db.select().from(food_log)).toEqual([b]);

  await tick();
  await deleteLog(db, a.id);
  const [c] = await db.select().from(food_log);
  expect(c!.deleted_at).toBe(c!.updated_at);
  expect(c!.updated_at > b.updated_at).toBe(true);
  expect((await loadDay(db, day)).entries).toEqual([]);
});
