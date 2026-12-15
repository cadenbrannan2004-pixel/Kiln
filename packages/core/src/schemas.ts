// Row contracts: one schema per table in supabase/migrations/ (init + 014 value bounds),
// same snake_case column names so sync can pass rows through untouched.
// Every bound matches a DB check, so a row that parses here is never rejected by Postgres.
// z.number() already rejects NaN and ±Infinity; .max() on text counts UTF-16 units, which is
// never fewer than Postgres char_length's code points, so zod is the stricter side.
import { z } from 'zod';

const uuid = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const date = z.iso.date();
/** [0, max] */
const upTo = (max: number) => z.number().min(0).max(max);
/** (0, max] */
const above0UpTo = (max: number) => z.number().positive().max(max);
const int = z.int32();
const text = (max: number) => z.string().max(max);

const sync = { id: uuid, user_id: uuid, updated_at: timestamp, deleted_at: timestamp.nullable() };
/** food/exercise: null user_id = shared seed row. */
const sharedSync = { ...sync, user_id: uuid.nullable() };

export const sexSchema = z.enum(['male', 'female']);
export const unitPrefSchema = z.enum(['kg', 'lb']);
export const goalSchema = z.enum(['cut', 'maintain', 'bulk']);
export const foodSourceSchema = z.enum(['off', 'usda', 'custom']);

export const profileSchema = z.object({
  ...sync,
  sex: sexSchema.nullable(),
  birth_year: int.min(1900).max(2100).nullable(),
  height_cm: above0UpTo(300).nullable(),
  activity_factor: z.number().min(1).max(2.5).nullable(),
  unit_pref: unitPrefSchema,
  goal: goalSchema,
  /** Weekly bodyweight change as % of bodyweight; null when maintaining. */
  goal_rate_pct: above0UpTo(1.5).nullable(),
}).refine((p) => p.goal !== 'maintain' || p.goal_rate_pct === null, { message: 'maintain has no rate', path: ['goal_rate_pct'] });

export const targetsSchema = z.object({
  ...sync,
  effective_from: date,
  kcal: upTo(20000),
  protein_g: upTo(2000),
  carbs_g: upTo(2000),
  fat_g: upTo(2000),
});

export const foodSchema = z.object({
  ...sharedSync,
  source: foodSourceSchema,
  source_id: text(100).nullable(),
  name: text(200),
  brand: text(200).nullable(),
  serving_g: above0UpTo(5000).nullable(),
  kcal_100g: upTo(1000),
  protein_100g: upTo(100),
  carbs_100g: upTo(100),
  fat_100g: upTo(100),
});

export const mealTemplateSchema = z.object({ ...sync, name: text(200) });

export const mealTemplateItemSchema = z.object({
  ...sync,
  template_id: uuid,
  food_id: uuid,
  grams: above0UpTo(10000),
});

/** A meal: entries eaten together on a local date, started at a local wall-clock minute (0 = 00:00, 1439 = 23:59). */
export const mealSchema = z.object({ ...sync, date, minute_of_day: int.min(0).max(1439) });

/** `date` always equals its meal's date (Postgres enforces it with a composite FK). */
export const foodLogSchema = z.object({
  ...sync,
  date,
  meal_id: uuid,
  food_id: uuid,
  grams: above0UpTo(10000),
});

export const bodyweightSchema = z.object({ ...sync, date, kg: above0UpTo(700) });

export const exerciseSchema = z.object({
  ...sharedSync,
  name: text(200),
  primary_muscle: text(50),
  equipment: text(50).nullable(),
});

export const workoutTemplateSchema = z.object({ ...sync, name: text(200) });

export const workoutTemplateItemSchema = z.object({
  ...sync,
  template_id: uuid,
  exercise_id: uuid,
  position: int,
  target_sets: int.min(1).max(100).nullable(),
  target_reps: int.min(1).max(1000).nullable(),
  /** The starting weight for this exercise (20261215 migration). */
  target_kg: upTo(2000).nullable(),
});

export const workoutSessionSchema = z
  .object({
    ...sync,
    started_at: timestamp,
    ended_at: timestamp.nullable(),
    template_id: uuid.nullable(),
    notes: text(5000).nullable(),
  })
  .refine((s) => s.ended_at === null || Date.parse(s.ended_at) >= Date.parse(s.started_at), {
    message: 'ended_at must not be before started_at',
    path: ['ended_at'],
  });

export const workoutSetSchema = z.object({
  ...sync,
  session_id: uuid,
  exercise_id: uuid,
  position: int,
  reps: int.min(0).max(1000),
  kg: upTo(2000),
  rpe: z.number().min(1).max(10).nullable(),
  is_warmup: z.boolean(),
});

export type Sex = z.infer<typeof sexSchema>;
export type UnitPref = z.infer<typeof unitPrefSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type FoodSource = z.infer<typeof foodSourceSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Targets = z.infer<typeof targetsSchema>;
export type Food = z.infer<typeof foodSchema>;
export type MealTemplate = z.infer<typeof mealTemplateSchema>;
export type MealTemplateItem = z.infer<typeof mealTemplateItemSchema>;
export type Meal = z.infer<typeof mealSchema>;
export type FoodLog = z.infer<typeof foodLogSchema>;
export type Bodyweight = z.infer<typeof bodyweightSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type WorkoutTemplate = z.infer<typeof workoutTemplateSchema>;
export type WorkoutTemplateItem = z.infer<typeof workoutTemplateItemSchema>;
export type WorkoutSession = z.infer<typeof workoutSessionSchema>;
export type WorkoutSet = z.infer<typeof workoutSetSchema>;
