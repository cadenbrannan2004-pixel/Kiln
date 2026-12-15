import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import {
  bodyweightSchema,
  exerciseSchema,
  foodLogSchema,
  foodSchema,
  mealSchema,
  mealTemplateItemSchema,
  mealTemplateSchema,
  profileSchema,
  targetsSchema,
  workoutSessionSchema,
  workoutSetSchema,
  workoutTemplateItemSchema,
  workoutTemplateSchema,
} from './schemas';

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const OTHER = '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d';
const TS = '2026-12-07T10:00:00+00:00';
const sync = { id: ID, user_id: USER, updated_at: TS, deleted_at: null };

const valid: [string, z.ZodType, Record<string, unknown>][] = [
  ['profile', profileSchema, { ...sync, sex: 'male', birth_year: 1996, height_cm: 180, activity_factor: 1.55, unit_pref: 'kg', goal: 'cut', goal_rate_pct: 0.5 }],
  ['targets', targetsSchema, { ...sync, effective_from: '2026-12-07', kcal: 2500, protein_g: 160, carbs_g: 300, fat_g: 70 }],
  ['food', foodSchema, { ...sync, source: 'off', source_id: '737628064502', name: 'Oats', brand: null, serving_g: 40, kcal_100g: 379, protein_100g: 13, carbs_100g: 68, fat_100g: 6.5 }],
  ['meal_template', mealTemplateSchema, { ...sync, name: 'Usual breakfast' }],
  ['meal_template_item', mealTemplateItemSchema, { ...sync, template_id: OTHER, food_id: OTHER, grams: 80 }],
  ['meal', mealSchema, { ...sync, date: '2026-12-07', minute_of_day: 480 }],
  ['food_log', foodLogSchema, { ...sync, date: '2026-12-07', meal_id: OTHER, food_id: OTHER, grams: 80 }],
  ['bodyweight', bodyweightSchema, { ...sync, date: '2026-12-07', kg: 80.4 }],
  ['exercise', exerciseSchema, { ...sync, name: 'Bench press', primary_muscle: 'chest', equipment: 'barbell' }],
  ['workout_template', workoutTemplateSchema, { ...sync, name: 'Push' }],
  ['workout_template_item', workoutTemplateItemSchema, { ...sync, template_id: OTHER, exercise_id: OTHER, position: 0, target_sets: 3, target_reps: 8, target_kg: null }],
  ['workout_session', workoutSessionSchema, { ...sync, started_at: TS, ended_at: '2026-12-07T11:00:00Z', template_id: null, notes: null }],
  ['workout_set', workoutSetSchema, { ...sync, session_id: OTHER, exercise_id: OTHER, position: 0, reps: 5, kg: 100, rpe: 8, is_warmup: false }],
];
const row = (table: string) => valid.find(([t]) => t === table)!;

describe('valid rows', () => {
  it.each(valid)('%s parses', (_t, schema, data) => {
    expect(schema.parse(data)).toEqual(data);
  });

  it('accepts a Z timestamp and a +00:00 timestamp', () => {
    const [, schema, data] = row('bodyweight');
    expect(schema.safeParse({ ...data, updated_at: '2026-12-07T10:00:00Z' }).success).toBe(true);
    expect(schema.safeParse({ ...data, updated_at: '2026-12-07T10:00:00.123456+00:00' }).success).toBe(true);
  });

  it('accepts a soft-deleted row', () => {
    const [, schema, data] = row('bodyweight');
    expect(schema.safeParse({ ...data, deleted_at: TS }).success).toBe(true);
  });

  it.each(['food', 'exercise'])('%s allows null user_id (shared seed row)', (table) => {
    const [, schema, data] = row(table);
    expect(schema.safeParse({ ...data, user_id: null }).success).toBe(true);
  });

  it('profile allows its nullable columns to be null', () => {
    const [, schema, data] = row('profile');
    const empty = { ...data, sex: null, birth_year: null, height_cm: null, activity_factor: null, goal_rate_pct: null };
    expect(schema.safeParse(empty).success).toBe(true);
  });

  it('profile: maintain has no rate (the cross-column check in 040)', () => {
    const [, schema, data] = row('profile');
    expect(schema.safeParse({ ...data, goal: 'maintain', goal_rate_pct: null }).success).toBe(true);
    expect(schema.safeParse({ ...data, goal: 'maintain', goal_rate_pct: 0.5 }).success).toBe(false);
  });
});

// One case per single-column `check` in supabase/migrations/ (init + 014 bounds), plus type guards.
const invalid: [string, string, unknown][] = [
  ['bodyweight', 'user_id', null],
  ['bodyweight', 'id', 'not-a-uuid'],
  ['bodyweight', 'updated_at', '2026-12-07 10:00'],
  ['bodyweight', 'date', '2026-13-01'],
  ['profile', 'sex', 'other'],
  ['profile', 'birth_year', 1899],
  ['profile', 'birth_year', 2101],
  ['profile', 'birth_year', 1996.5],
  ['profile', 'height_cm', 0],
  ['profile', 'activity_factor', 0.9],
  ['profile', 'activity_factor', 3],
  ['profile', 'unit_pref', 'stone'],
  ['profile', 'goal', 'recomp'],
  ['profile', 'goal_rate_pct', 0],
  ['profile', 'goal_rate_pct', 1.51],
  ['targets', 'kcal', -1],
  ['targets', 'protein_g', -1],
  ['targets', 'carbs_g', -1],
  ['targets', 'fat_g', -1],
  ['food', 'source', 'myfitnesspal'],
  ['food', 'serving_g', 0],
  ['food', 'kcal_100g', -1],
  ['food', 'protein_100g', -1],
  ['food', 'carbs_100g', -1],
  ['food', 'fat_100g', -1],
  ['meal_template_item', 'grams', 0],
  ['meal', 'minute_of_day', -1],
  ['meal', 'minute_of_day', 1440],
  ['meal', 'minute_of_day', 480.5],
  ['meal', 'date', '2026-12-07T08:00:00Z'],
  ['food_log', 'meal_id', 'breakfast'],
  ['food_log', 'grams', 0],
  ['bodyweight', 'kg', 0],
  ['workout_template_item', 'position', 1.5],
  ['workout_template_item', 'target_sets', 0],
  ['workout_template_item', 'target_reps', 0],
  ['workout_template_item', 'target_kg', -0.01],
  ['workout_template_item', 'target_kg', NaN],
  ['workout_set', 'reps', -1],
  ['workout_set', 'reps', 2.5],
  ['workout_set', 'kg', -1],
  ['workout_set', 'rpe', 0.5],
  ['workout_set', 'rpe', 11],
  ['workout_set', 'is_warmup', 'no'],
  // 014 upper bounds and text caps
  ['profile', 'height_cm', 300.01],
  ['targets', 'kcal', 20000.01],
  ['targets', 'protein_g', 2000.01],
  ['targets', 'carbs_g', 2000.01],
  ['targets', 'fat_g', 2000.01],
  ['food', 'serving_g', 5000.01],
  ['food', 'kcal_100g', 1000.01],
  ['food', 'protein_100g', 100.01],
  ['food', 'carbs_100g', 100.01],
  ['food', 'fat_100g', 100.01],
  ['food', 'name', 'x'.repeat(201)],
  ['food', 'brand', 'x'.repeat(201)],
  ['food', 'source_id', 'x'.repeat(101)],
  ['meal_template', 'name', 'x'.repeat(201)],
  ['meal_template_item', 'grams', 10000.01],
  ['food_log', 'grams', 10000.01],
  ['bodyweight', 'kg', 700.01],
  ['bodyweight', 'kg', NaN],
  ['bodyweight', 'kg', Infinity],
  ['exercise', 'name', 'x'.repeat(201)],
  ['exercise', 'primary_muscle', 'x'.repeat(51)],
  ['exercise', 'equipment', 'x'.repeat(51)],
  ['workout_template', 'name', 'x'.repeat(201)],
  ['workout_template_item', 'position', 2 ** 31],
  ['workout_template_item', 'target_sets', 101],
  ['workout_template_item', 'target_reps', 1001],
  ['workout_template_item', 'target_kg', 2000.01],
  ['workout_template_item', 'target_kg', Infinity],
  ['workout_session', 'notes', 'x'.repeat(5001)],
  ['workout_set', 'kg', 2000.01],
  ['workout_set', 'reps', 1001],
  ['workout_set', 'position', -(2 ** 31) - 1],
];

describe('invalid rows', () => {
  it.each(invalid)('%s rejects %s = %j', (table, field, value) => {
    const [, schema, data] = row(table);
    expect(schema.safeParse({ ...data, [field]: value }).success).toBe(false);
  });
});

// Same values as the PASS-CHECK row in supabase/tests/bounds_test.sql.
const atLimits: Record<string, Record<string, unknown>> = {
  profile: { height_cm: 300 },
  targets: { kcal: 20000, protein_g: 2000, carbs_g: 2000, fat_g: 2000 },
  food: { source_id: 'x'.repeat(100), name: 'x'.repeat(200), brand: 'x'.repeat(200), serving_g: 5000, kcal_100g: 1000, protein_100g: 100, carbs_100g: 100, fat_100g: 100 },
  meal_template: { name: 'x'.repeat(200) },
  meal_template_item: { grams: 10000 },
  food_log: { grams: 10000 },
  bodyweight: { kg: 700 },
  exercise: { name: 'x'.repeat(200), primary_muscle: 'x'.repeat(50), equipment: 'x'.repeat(50) },
  workout_template: { name: 'x'.repeat(200) },
  workout_template_item: { position: 2 ** 31 - 1, target_sets: 100, target_reps: 1000, target_kg: 2000 },
  workout_session: { notes: 'x'.repeat(5000) },
  workout_set: { position: -(2 ** 31), reps: 1000, kg: 2000 },
};

describe('value bounds', () => {
  it.each(Object.entries(atLimits))('%s accepts every value at its limit', (table, limits) => {
    const [, schema, data] = row(table);
    expect(schema.safeParse({ ...data, ...limits }).success).toBe(true);
  });

  it('workout_session rejects ended_at before started_at', () => {
    const [, schema, data] = row('workout_session');
    expect(schema.safeParse({ ...data, ended_at: '2026-12-07T09:59:59Z' }).success).toBe(false);
  });

  it('workout_session compares times as instants: same instant in another offset is fine, an open session is fine', () => {
    const [, schema, data] = row('workout_session');
    expect(schema.safeParse({ ...data, ended_at: '2026-12-07T05:00:00-05:00' }).success).toBe(true);
    expect(schema.safeParse({ ...data, ended_at: null }).success).toBe(true);
  });
});
