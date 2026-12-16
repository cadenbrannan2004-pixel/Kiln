/// <reference types="node" />
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asc } from 'drizzle-orm';
import { expect, it, vi } from 'vitest';

import { exercise, food } from '../db/schema';
import { seedCommonFoods } from './foods';
import { testDb } from './test-db';
import { seedExercises } from './training';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const MIGRATION = join(__dirname, '../../../../supabase/migrations/20261216000000_seed_exercises_and_foods.sql');

const literal = (v: unknown) => (v === null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function insert(table: string, rows: Record<string, unknown>[]): string {
  const cols = Object.keys(rows[0]!);
  const values = rows.map((r) => `  (${cols.map((c) => literal(r[c])).join(', ')})`).join(',\n');
  return `insert into ${table} (${cols.join(', ')}) values\n${values}\non conflict (id) do nothing;\n`;
}

// The migration is generated from the rows a device actually seeds, so ids, values and updated_at can't drift.
// After an append to exerciseSeed.ts / foodSeed.ts: UPDATE=1 pnpm --filter app test seedMigration, and ship it as a NEW migration.
it('the seed migration holds exactly the local exercise and food seed rows', async () => {
  const db = testDb();
  await seedExercises(db);
  await seedCommonFoods(db);
  const exercises = await db.select().from(exercise).orderBy(asc(exercise.id));
  const foods = await db.select().from(food).orderBy(asc(food.id));
  expect(exercises.length).toBeGreaterThan(80);
  expect(foods.length).toBeGreaterThan(100);

  const sql =
    '-- Shared seed rows (user_id null) so synced logs that point at a seeded exercise or food satisfy their FKs.\n' +
    '-- Generated from apps/app/src/data/{exerciseSeed,foodSeed}.ts by apps/app/src/data/seedMigration.test.ts; do not edit by hand.\n' +
    '-- Same fixed ids and updated_at as every device seeds locally; idempotent.\n\n' +
    insert('exercise', exercises) +
    '\n' +
    insert('food', foods);

  if (process.env.UPDATE === '1') writeFileSync(MIGRATION, sql);
  expect(readFileSync(MIGRATION, 'utf8')).toBe(sql);
});
