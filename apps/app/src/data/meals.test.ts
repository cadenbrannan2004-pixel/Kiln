import type { NewFood } from '@kiln/core';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it, vi } from 'vitest';

import { food_log, meal_template, meal_template_item } from '../db/schema';
import { deleteFood, saveFood } from './foods';
import { loadDay, logFood } from './log';
import {
  deleteMealTemplate,
  listMealTemplates,
  logMealTemplate,
  renameMealTemplate,
  saveMealTemplate,
  templateFromSlot,
} from './meals';
import { type Db } from './rows';
import { testDb } from './test-db';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const f = (name: string, kcal: number): NewFood => ({
  source: 'custom',
  source_id: null,
  name,
  brand: null,
  serving_g: null,
  kcal_100g: kcal,
  protein_100g: 10,
  carbs_100g: 20,
  fat_100g: 5,
});
const day = '2026-12-11';

let db: Db;
let oats: string;
let milk: string;
beforeEach(async () => {
  db = testDb();
  oats = (await saveFood(db, user, f('Oats', 380))).id;
  milk = (await saveFood(db, user, f('Milk', 60))).id;
});

it('logMealTemplate writes one log per item with the template grams, skipping deleted items', async () => {
  const id = await saveMealTemplate(db, user, ' Breakfast ', [
    { food_id: oats, grams: 80 },
    { food_id: milk, grams: 250 },
  ]);
  const logs = await logMealTemplate(db, user, id, day, 'breakfast');
  expect(logs.map((l) => [l.food_id, l.grams, l.slot, l.date])).toEqual([
    [oats, 80, 'breakfast', day],
    [milk, 250, 'breakfast', day],
  ]);
  expect((await loadDay(db, day)).totals.total.kcal).toBe(380 * 0.8 + 60 * 2.5);

  await db.update(meal_template_item).set({ deleted_at: logs[0]!.updated_at }).where(eq(meal_template_item.food_id, milk));
  expect((await logMealTemplate(db, user, id, '2026-12-12', 'lunch')).map((l) => l.food_id)).toEqual([oats]);
});

it('a failing item rolls back the whole template', async () => {
  const id = await saveMealTemplate(db, user, 'B', [{ food_id: oats, grams: 80 }]);
  // A bad row that bypassed zod (e.g. synced from an older client): grams 0 breaks the log bound.
  await db.insert(meal_template_item).values({ id: crypto.randomUUID(), user_id: user, updated_at: new Date().toISOString(), deleted_at: null, template_id: id, food_id: milk, grams: 0 });
  await expect(logMealTemplate(db, user, id, day, 'breakfast')).rejects.toThrow();
  expect(await db.select().from(food_log)).toEqual([]);
});

it('saveMealTemplate validates everything before writing', async () => {
  await expect(saveMealTemplate(db, user, 'B', [])).rejects.toThrow('at least one item');
  await expect(saveMealTemplate(db, user, 'B', [{ food_id: oats, grams: 80 }, { food_id: milk, grams: 0 }])).rejects.toThrow();
  await expect(saveMealTemplate(db, user, 'x'.repeat(201), [{ food_id: oats, grams: 80 }])).rejects.toThrow();
  await expect(saveMealTemplate(db, user, '   ', [{ food_id: oats, grams: 80 }])).rejects.toThrow('needs a name');
  await expect(saveMealTemplate(db, user, '', [{ food_id: oats, grams: 80 }])).rejects.toThrow('needs a name');
  expect(await db.select().from(meal_template)).toEqual([]);
  expect(await db.select().from(meal_template_item)).toEqual([]);
});

it('templateFromSlot copies a slot; an empty slot throws', async () => {
  for (const [food_id, grams] of [[oats, 80], [milk, 250], [oats, 20]] as const) await logFood(db, user, { date: day, slot: 'breakfast', food_id, grams });
  const gone = await logFood(db, user, { date: day, slot: 'breakfast', food_id: milk, grams: 999 });
  await db.update(food_log).set({ deleted_at: gone.updated_at }).where(eq(food_log.id, gone.id));
  await logFood(db, user, { date: day, slot: 'lunch', food_id: milk, grams: 100 });

  const id = await templateFromSlot(db, user, 'My usual breakfast', day, 'breakfast');
  const [view] = await listMealTemplates(db);
  expect(view!.template).toMatchObject({ id, name: 'My usual breakfast' });
  expect(view!.items.map((i) => i.item.grams).sort((a, b) => a - b)).toEqual([20, 80, 250]);
  await expect(templateFromSlot(db, user, 'Dinner', day, 'dinner')).rejects.toThrow('no dinner entries');
  await expect(templateFromSlot(db, user, ' ', day, 'breakfast')).rejects.toThrow('needs a name');
  expect(await listMealTemplates(db)).toHaveLength(1);
});

it('listMealTemplates sorts by name, sums macros, excludes deleted templates, keeps deleted foods', async () => {
  const b = await saveMealTemplate(db, user, 'Breakfast', [{ food_id: oats, grams: 80 }, { food_id: milk, grams: 250 }]);
  const a = await saveMealTemplate(db, user, 'After gym', [{ food_id: milk, grams: 500 }]);
  const gone = await saveMealTemplate(db, user, 'Old', [{ food_id: oats, grams: 10 }]);
  await deleteMealTemplate(db, gone);
  await deleteFood(db, milk);

  const list = await listMealTemplates(db);
  expect(list.map((t) => t.template.id)).toEqual([a, b]);
  expect(list[1]!.macros).toEqual({ kcal: 304 + 150, protein_g: 8 + 25, carbs_g: 16 + 50, fat_g: 4 + 12.5 });
  expect(list[0]!.items[0]!.food.deleted_at).not.toBeNull();
  expect((await db.select().from(meal_template_item).where(eq(meal_template_item.template_id, gone)))[0]!.deleted_at).not.toBeNull();
  await expect(logMealTemplate(db, user, gone, day, 'lunch')).rejects.toThrow('not found');
});

it('renameMealTemplate trims, bumps updated_at, validates', async () => {
  const id = await saveMealTemplate(db, user, 'B', [{ food_id: oats, grams: 80 }]);
  const [before] = await db.select().from(meal_template);
  await new Promise((r) => setTimeout(r, 2));
  const t = await renameMealTemplate(db, id, '  Big breakfast ');
  expect(t.name).toBe('Big breakfast');
  expect(t.updated_at > before!.updated_at).toBe(true);
  await expect(renameMealTemplate(db, id, 'x'.repeat(201))).rejects.toThrow();
  await expect(renameMealTemplate(db, id, '  ')).rejects.toThrow('needs a name');
  expect((await listMealTemplates(db))[0]!.template.name).toBe('Big breakfast');
  await expect(renameMealTemplate(db, crypto.randomUUID(), 'x')).rejects.toThrow('not found');
  expect(await listMealTemplates(db)).toHaveLength(1);
});

it('listMealTemplates is empty with no templates; an item whose food is missing throws', async () => {
  expect(await listMealTemplates(db)).toEqual([]);
  const id = await saveMealTemplate(db, user, 'B', [{ food_id: oats, grams: 80 }]);
  await db.update(meal_template_item).set({ food_id: crypto.randomUUID() }).where(eq(meal_template_item.template_id, id));
  await expect(listMealTemplates(db)).rejects.toThrow('missing food');
});
