import type { NewFood } from '@kiln/core';
import { beforeEach, expect, it, vi } from 'vitest';

import { food } from '../db/schema';
import { deleteFood, findFoodBySource, getFood, recentFoods, saveFood, searchLocalFoods, updateFood } from './foods';
import { logFood } from './log';
import { type Db, localDate } from './rows';
import { testDb } from './test-db';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const base: NewFood = {
  source: 'custom',
  source_id: null,
  name: 'Oats',
  brand: null,
  serving_g: null,
  kcal_100g: 380,
  protein_100g: 13,
  carbs_100g: 60,
  fat_100g: 7,
};
const nutella: NewFood = { ...base, source: 'off', source_id: '3017620422003', name: 'Nutella', brand: 'Ferrero' };

let db: Db;
beforeEach(() => {
  db = testDb();
});

const eat = (food_id: string, days: number) => logFood(db, user, { date: localDate(days), minute_of_day: 720 }, { food_id, grams: 50 });

it('saveFood dedupes by source + source_id, never for custom foods', async () => {
  const a = await saveFood(db, user, nutella);
  const b = await saveFood(db, user, nutella);
  expect(b.id).toBe(a.id);
  expect(await findFoodBySource(db, 'off', '3017620422003')).toEqual(a);

  const c1 = await saveFood(db, user, base);
  const c2 = await saveFood(db, user, base);
  expect(c2.id).not.toBe(c1.id);
  expect(await db.select().from(food)).toHaveLength(3);
});

it('a deleted food is not reused by saveFood, but getFood still returns it', async () => {
  const a = await saveFood(db, user, nutella);
  await deleteFood(db, a.id);
  expect(await findFoodBySource(db, 'off', '3017620422003')).toBeUndefined();
  expect((await saveFood(db, user, nutella)).id).not.toBe(a.id);
  expect((await getFood(db, a.id))?.deleted_at).not.toBeNull();
});

it('a write that breaks a bound throws and writes nothing', async () => {
  await expect(saveFood(db, user, { ...base, protein_100g: 120 })).rejects.toThrow();
  const a = await saveFood(db, user, base);
  await expect(updateFood(db, a.id, { protein_100g: 120 })).rejects.toThrow();
  expect(await db.select().from(food)).toEqual([a]);
});

it('updateFood patches the row and bumps updated_at', async () => {
  const a = await saveFood(db, user, base);
  await new Promise((r) => setTimeout(r, 2));
  const b = await updateFood(db, a.id, { name: 'Rolled oats', serving_g: 40 });
  expect(b).toMatchObject({ id: a.id, name: 'Rolled oats', serving_g: 40, kcal_100g: 380 });
  expect(b.updated_at > a.updated_at).toBe(true);
  expect(await getFood(db, a.id)).toEqual(b);
  await expect(updateFood(db, crypto.randomUUID(), { name: 'x' })).rejects.toThrow('not found');
});

it('searchLocalFoods matches name or brand, ranks by recent logs, skips deleted foods', async () => {
  const greek = await saveFood(db, user, { ...base, name: 'Greek Yogurt' });
  const branded = await saveFood(db, user, { ...base, name: 'Strawberry cup', brand: 'Yoggi' });
  const gone = await saveFood(db, user, { ...base, name: 'Yogurt drink' });
  await saveFood(db, user, { ...base, name: 'Bread' });
  await deleteFood(db, gone.id);

  expect((await searchLocalFoods(db, 'yog')).map((f) => f.name)).toEqual(['Greek Yogurt', 'Strawberry cup']); // by name

  await eat(greek.id, 0);
  for (const d of [1, 2, 3]) await eat(branded.id, d);
  await eat(greek.id, 40); // outside the 30-day window: doesn't count
  expect((await searchLocalFoods(db, ' YOG ')).map((f) => f.id)).toEqual([branded.id, greek.id]);
  expect(await searchLocalFoods(db, 'yog', 1)).toHaveLength(1);
});

it('searchLocalFoods treats % and _ as literal characters', async () => {
  await saveFood(db, user, { ...base, name: '2% milk' });
  await saveFood(db, user, { ...base, name: '20g bar' });
  await saveFood(db, user, { ...base, name: 'a_b' });
  await saveFood(db, user, { ...base, name: 'axb' });
  expect((await searchLocalFoods(db, '2%')).map((f) => f.name)).toEqual(['2% milk']);
  expect((await searchLocalFoods(db, 'a_b')).map((f) => f.name)).toEqual(['a_b']);
});

it('recentFoods lists foods by their latest non-deleted log', async () => {
  const a = await saveFood(db, user, { ...base, name: 'A' });
  const b = await saveFood(db, user, { ...base, name: 'B' });
  const c = await saveFood(db, user, { ...base, name: 'C' });
  await saveFood(db, user, { ...base, name: 'never logged' });
  await eat(a.id, 0);
  await new Promise((r) => setTimeout(r, 2));
  await eat(b.id, 0);
  await new Promise((r) => setTimeout(r, 2));
  await eat(a.id, 0);
  await eat(c.id, 0);
  await deleteFood(db, c.id);
  expect((await recentFoods(db)).map((f) => f.name)).toEqual(['A', 'B']);
  expect(await recentFoods(db, 1)).toHaveLength(1);
});
