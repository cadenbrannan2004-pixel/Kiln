// Row contracts: one schema per table in supabase/migrations/20261206000000_init.sql,
// same snake_case column names so sync can pass rows through untouched.
import { z } from 'zod';

const uuid = z.uuid();
const timestamp = z.iso.datetime({ offset: true });
const date = z.iso.date();
const nonNegative = z.number().nonnegative();
const positive = z.number().positive();
const int = z.number().int();

const sync = { id: uuid, user_id: uuid, updated_at: timestamp, deleted_at: timestamp.nullable() };
/** food/exercise: null user_id = shared seed row. */
const sharedSync = { ...sync, user_id: uuid.nullable() };

export const sexSchema = z.enum(['male', 'female']);
export const unitPrefSchema = z.enum(['kg', 'lb']);
export const foodSourceSchema = z.enum(['off', 'usda', 'custom']);
export const slotSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);

export const profileSchema = z.object({
  ...sync,
  sex: sexSchema.nullable(),
  birth_year: int.min(1900).max(2100).nullable(),
  height_cm: positive.nullable(),
  activity_factor: z.number().min(1).max(2.5).nullable(),
  unit_pref: unitPrefSchema,
});

export const targetsSchema = z.object({
  ...sync,
  effective_from: date,
  kcal: nonNegative,
  protein_g: nonNegative,
  carbs_g: nonNegative,
  fat_g: nonNegative,
});

export const foodSchema = z.object({
  ...sharedSync,
  source: foodSourceSchema,
  source_id: z.string().nullable(),
  name: z.string(),
  brand: z.string().nullable(),
  serving_g: positive.nullable(),
  kcal_100g: nonNegative,
  protein_100g: nonNegative,
  carbs_100g: nonNegative,
  fat_100g: nonNegative,
});

export const mealTemplateSchema = z.object({ ...sync, name: z.string() });

export const mealTemplateItemSchema = z.object({
  ...sync,
  template_id: uuid,
  food_id: uuid,
  grams: positive,
});

export const foodLogSchema = z.object({
  ...sync,
  date,
  slot: slotSchema,
  food_id: uuid,
  grams: positive,
});

export const bodyweightSchema = z.object({ ...sync, date, kg: positive });

export const exerciseSchema = z.object({
  ...sharedSync,
  name: z.string(),
  primary_muscle: z.string(),
  equipment: z.string().nullable(),
});

export const workoutTemplateSchema = z.object({ ...sync, name: z.string() });

export const workoutTemplateItemSchema = z.object({
  ...sync,
  template_id: uuid,
  exercise_id: uuid,
  position: int,
  target_sets: int.positive().nullable(),
  target_reps: int.positive().nullable(),
});

/** `ended_at >= started_at` is a cross-column check, enforced by the DB only. */
export const workoutSessionSchema = z.object({
  ...sync,
  started_at: timestamp,
  ended_at: timestamp.nullable(),
  template_id: uuid.nullable(),
  notes: z.string().nullable(),
});

export const workoutSetSchema = z.object({
  ...sync,
  session_id: uuid,
  exercise_id: uuid,
  position: int,
  reps: int.nonnegative(),
  kg: nonNegative,
  rpe: z.number().min(1).max(10).nullable(),
  is_warmup: z.boolean(),
});

export type Sex = z.infer<typeof sexSchema>;
export type UnitPref = z.infer<typeof unitPrefSchema>;
export type FoodSource = z.infer<typeof foodSourceSchema>;
export type Slot = z.infer<typeof slotSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Targets = z.infer<typeof targetsSchema>;
export type Food = z.infer<typeof foodSchema>;
export type MealTemplate = z.infer<typeof mealTemplateSchema>;
export type MealTemplateItem = z.infer<typeof mealTemplateItemSchema>;
export type FoodLog = z.infer<typeof foodLogSchema>;
export type Bodyweight = z.infer<typeof bodyweightSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type WorkoutTemplate = z.infer<typeof workoutTemplateSchema>;
export type WorkoutTemplateItem = z.infer<typeof workoutTemplateItemSchema>;
export type WorkoutSession = z.infer<typeof workoutSessionSchema>;
export type WorkoutSet = z.infer<typeof workoutSetSchema>;
