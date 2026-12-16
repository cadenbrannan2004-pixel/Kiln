import type { NewFood } from '@kiln/core';
import { beforeEach, expect, it, vi } from 'vitest';

import { food } from '../db/schema';
import { deleteFood, findFoodBySource, getFood, recentFoods, saveFood, searchLocalFoods, seedCommonFoods, updateFood } from './foods';
import { FOOD_SEED } from './foodSeed';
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

it('searchLocalFoods matches name or brand, best match first, recent logs break ties, skips deleted foods', async () => {
  const vanilla = await saveFood(db, user, { ...base, name: 'Vanilla yogurt' });
  const cup = await saveFood(db, user, { ...base, name: 'Yogurt cup' });
  const branded = await saveFood(db, user, { ...base, name: 'Strawberry cup', brand: 'Yoggi' });
  const gone = await saveFood(db, user, { ...base, name: 'Yogurt drink' });
  await saveFood(db, user, { ...base, name: 'Bread' });
  await deleteFood(db, gone.id);

  expect((await searchLocalFoods(db, 'yog')).map((f) => f.id)).toEqual([vanilla.id, cup.id, branded.id]); // name before brand

  await eat(vanilla.id, 0);
  for (const d of [1, 2, 3]) await eat(cup.id, d);
  await eat(vanilla.id, 40); // outside the 30-day window: doesn't count
  expect((await searchLocalFoods(db, ' YOG ')).map((f) => f.id)).toEqual([cup.id, vanilla.id, branded.id]);
  expect(await searchLocalFoods(db, 'yog', 1)).toHaveLength(1);
});

it('searchLocalFoods: % and _ are not wildcards', async () => {
  await saveFood(db, user, { ...base, name: '2% milk' });
  await saveFood(db, user, { ...base, name: '20g bar' });
  await saveFood(db, user, { ...base, name: 'a_b' });
  await saveFood(db, user, { ...base, name: 'axb' });
  expect((await searchLocalFoods(db, '2%')).map((f) => f.name)).toEqual(['2% milk']);
  expect((await searchLocalFoods(db, 'a_b')).map((f) => f.name)).not.toContain('axb');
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

it('the food seed: ~110 unique everyday foods, inserted once, valid, never in Recents until logged', async () => {
  expect(FOOD_SEED.length).toBeGreaterThanOrEqual(100);
  expect(FOOD_SEED.length).toBeLessThanOrEqual(120);
  expect(new Set(FOOD_SEED.map((f) => f.id)).size).toBe(FOOD_SEED.length);
  expect(new Set(FOOD_SEED.map((f) => f.slug)).size).toBe(FOOD_SEED.length);
  expect(new Set(FOOD_SEED.map((f) => f.name.toLowerCase())).size).toBe(FOOD_SEED.length);
  for (const f of FOOD_SEED) {
    // Atwater check catches a typo; fibre-rich foods (brussels sprouts, corn) sit up to ~20% under 4/4/9.
    const atwater = f.protein_100g * 4 + f.carbs_100g * 4 + f.fat_100g * 9;
    expect(Math.abs(atwater - f.kcal_100g), f.name).toBeLessThanOrEqual(Math.max(10, f.kcal_100g * 0.25));
  }

  await seedCommonFoods(db);
  await seedCommonFoods(db); // idempotent
  const rows = await db.select().from(food);
  expect(rows).toHaveLength(FOOD_SEED.length);
  expect(rows.every((r) => r.user_id === null && r.source === 'usda' && r.source_id?.startsWith('seed:'))).toBe(true);
  expect(await findFoodBySource(db, 'usda', 'seed:banana')).toMatchObject({ name: 'Banana', kcal_100g: 89 });

  expect(await recentFoods(db)).toEqual([]);
  const banana = FOOD_SEED.find((f) => f.slug === 'banana')!;
  await eat(banana.id, 0);
  expect((await recentFoods(db)).map((f) => f.name)).toEqual(['Banana']);
});

it('searchLocalFoods over the seed: everyday staples first, in well under 10 ms a query', async () => {
  await seedCommonFoods(db);
  const top = async (q: string) => (await searchLocalFoods(db, q, 3)).map((f) => f.name);
  expect(await top('chicken')).toEqual(['Chicken breast, cooked', 'Chicken breast, raw', 'Chicken thigh, cooked']);
  expect((await top('chicken breast'))[0]).toBe('Chicken breast, cooked');
  expect((await top('eggs'))[0]).toBe('Egg, whole');
  expect((await top('banana'))[0]).toBe('Banana');
  expect((await top('greek yogurt')).slice(0, 2).sort()).toEqual(['Greek yogurt, plain, 2%', 'Greek yogurt, plain, nonfat']);
  expect(await top('rice')).toEqual(expect.arrayContaining(['White rice, cooked', 'Brown rice, cooked', 'Jasmine rice, cooked']));
  expect((await top('oatmeal'))[0]).toBe('Oatmeal, cooked');
  expect((await top('peanut butter'))[0]).toBe('Peanut butter');
  expect((await top('strawberry'))[0]).toBe('Strawberries');

  const mine = await saveFood(db, user, { ...base, name: 'Banana bread (mine)' });
  expect((await searchLocalFoods(db, 'banana')).map((f) => f.id)).toContain(mine.id);

  const t = performance.now();
  for (let i = 0; i < 20; i++) await searchLocalFoods(db, 'chicken breast');
  expect((performance.now() - t) / 20).toBeLessThan(10);
});

it('searchLocalFoods over the seed: a misspelled staple still finds it at once, in well under 10 ms a query', async () => {
  await seedCommonFoods(db);
  const top = async (q: string) => (await searchLocalFoods(db, q, 1)).map((f) => f.name)[0];
  expect(await top('chiken')).toBe('Chicken breast, cooked');
  expect(await top('chiken breast')).toBe('Chicken breast, cooked');
  expect(await top('bannana')).toBe('Banana');
  expect(await top('avacado')).toMatch(/^Avocado/);
  expect(await top('yougurt')).toMatch(/yogurt/i);
  expect(await top('greeek yogurt')).toMatch(/^Greek yogurt/);
  expect(await top('oatmael')).toBe('Oatmeal, cooked');
  expect(await top('brocoli')).toMatch(/^Broccoli/);
  expect(await top('chese')).toMatch(/cheese/i);
  expect(await top('protien')).toBe('Protein bar');
  expect(await top('chiken brest')).toBe('Chicken breast, cooked');

  const t = performance.now();
  for (let i = 0; i < 20; i++) await searchLocalFoods(db, 'chiken brest');
  expect((performance.now() - t) / 20).toBeLessThan(10);
});
