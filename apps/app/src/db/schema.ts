// Local mirror of supabase/migrations (same table and column names, so sync passes rows through untouched).
// SQLite types: uuid/date/timestamptz → text (ISO strings), numeric → real, int → integer, boolean → integer.
// No FKs, checks or RLS here: zod (@kiln/core) validates rows and the server enforces the rest.
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const sync = {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  updated_at: text('updated_at').notNull(),
  deleted_at: text('deleted_at'),
};
// Shared/seeded rows have no owner.
const sharedSync = { ...sync, user_id: text('user_id') };

export const profile = sqliteTable('profile', {
  ...sync,
  sex: text('sex'),
  birth_year: integer('birth_year'),
  height_cm: real('height_cm'),
  activity_factor: real('activity_factor'),
  unit_pref: text('unit_pref').notNull().default('kg'),
  goal: text('goal').notNull().default('maintain'),
  goal_rate_pct: real('goal_rate_pct'),
});

export const targets = sqliteTable('targets', {
  ...sync,
  effective_from: text('effective_from').notNull(),
  kcal: real('kcal').notNull(),
  protein_g: real('protein_g').notNull(),
  carbs_g: real('carbs_g').notNull(),
  fat_g: real('fat_g').notNull(),
});

export const food = sqliteTable('food', {
  ...sharedSync,
  source: text('source').notNull(),
  source_id: text('source_id'),
  name: text('name').notNull(),
  brand: text('brand'),
  serving_g: real('serving_g'),
  kcal_100g: real('kcal_100g').notNull(),
  protein_100g: real('protein_100g').notNull(),
  carbs_100g: real('carbs_100g').notNull(),
  fat_100g: real('fat_100g').notNull(),
});

export const meal_template = sqliteTable('meal_template', { ...sync, name: text('name').notNull() });

export const meal_template_item = sqliteTable('meal_template_item', {
  ...sync,
  template_id: text('template_id').notNull(),
  food_id: text('food_id').notNull(),
  grams: real('grams').notNull(),
});

// A meal starts at a local wall-clock minute on a local date (no time zone: it stays on the day it was logged).
export const meal = sqliteTable('meal', {
  ...sync,
  date: text('date').notNull(),
  minute_of_day: integer('minute_of_day').notNull(),
});

export const food_log = sqliteTable('food_log', {
  ...sync,
  date: text('date').notNull(),
  meal_id: text('meal_id').notNull(),
  food_id: text('food_id').notNull(),
  grams: real('grams').notNull(),
});

export const bodyweight = sqliteTable('bodyweight', {
  ...sync,
  date: text('date').notNull(),
  kg: real('kg').notNull(),
});

export const exercise = sqliteTable('exercise', {
  ...sharedSync,
  name: text('name').notNull(),
  primary_muscle: text('primary_muscle').notNull(),
  equipment: text('equipment'),
});

export const workout_template = sqliteTable('workout_template', { ...sync, name: text('name').notNull() });

export const workout_template_item = sqliteTable('workout_template_item', {
  ...sync,
  template_id: text('template_id').notNull(),
  exercise_id: text('exercise_id').notNull(),
  position: integer('position').notNull(),
  target_sets: integer('target_sets'),
  target_reps: integer('target_reps'),
  target_kg: real('target_kg'),
});

export const workout_session = sqliteTable('workout_session', {
  ...sync,
  started_at: text('started_at').notNull(),
  ended_at: text('ended_at'),
  template_id: text('template_id'),
  notes: text('notes'),
});

export const workout_set = sqliteTable('workout_set', {
  ...sync,
  session_id: text('session_id').notNull(),
  exercise_id: text('exercise_id').notNull(),
  position: integer('position').notNull(),
  reps: integer('reps').notNull(),
  kg: real('kg').notNull(),
  rpe: real('rpe'),
  is_warmup: integer('is_warmup', { mode: 'boolean' }).notNull().default(false),
});
