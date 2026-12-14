import type { Food, FoodLog, Meal } from './schemas';

/** Energy and macros, unrounded (the UI rounds for display). */
export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

const zero = (): Macros => ({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });

function add(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein_g: a.protein_g + b.protein_g, carbs_g: a.carbs_g + b.carbs_g, fat_g: a.fat_g + b.fat_g };
}

/** Only the per-100 g values are read, so an unsaved search result works too. */
export function entryMacros(food: Pick<Food, 'kcal_100g' | 'protein_100g' | 'carbs_100g' | 'fat_100g'>, grams: number): Macros {
  const k = grams / 100;
  return { kcal: food.kcal_100g * k, protein_g: food.protein_100g * k, carbs_g: food.carbs_100g * k, fat_g: food.fat_100g * k };
}

export type MealSummary = {
  meal: Meal;
  /** 1-based, by start time (ties by id); derived, so it changes when a meal is retimed or deleted. */
  number: number;
  entries: { log: FoodLog; food: Food; macros: Macros }[];
  subtotal: Macros;
};

/**
 * One day's meals in order, each with its number, entries (oldest first) and subtotal, plus the day total.
 * Only meals with at least one non-deleted log on that date show. A soft-deleted food still counts
 * (history stays right); a log whose food or meal is missing throws, because it means a sync bug, not user data.
 * A log under a soft-deleted meal is skipped (deleting a meal deletes its logs; this covers a half-synced pull).
 */
export function summarizeDay(
  meals: Meal[],
  logs: FoodLog[],
  foodsById: Map<string, Food>,
  date: string,
): { total: Macros; meals: MealSummary[] } {
  const mealsById = new Map(meals.map((m) => [m.id, m]));
  const groups = new Map<string, MealSummary>();
  let total = zero();
  for (const log of logs) {
    if (log.date !== date || log.deleted_at !== null) continue;
    const meal = mealsById.get(log.meal_id);
    if (!meal) throw new Error(`food_log ${log.id} references missing meal ${log.meal_id}`);
    if (meal.deleted_at !== null) continue;
    const food = foodsById.get(log.food_id);
    if (!food) throw new Error(`food_log ${log.id} references missing food ${log.food_id}`);
    const macros = entryMacros(food, log.grams);
    let g = groups.get(meal.id);
    if (!g) groups.set(meal.id, (g = { meal, number: 0, entries: [], subtotal: zero() }));
    g.entries.push({ log, food, macros });
    g.subtotal = add(g.subtotal, macros);
    total = add(total, macros);
  }
  const ordered = [...groups.values()].sort((a, b) => a.meal.minute_of_day - b.meal.minute_of_day || a.meal.id.localeCompare(b.meal.id));
  ordered.forEach((g, i) => {
    g.number = i + 1;
    g.entries.sort((a, b) => Date.parse(a.log.updated_at) - Date.parse(b.log.updated_at) || a.log.id.localeCompare(b.log.id));
  });
  return { total, meals: ordered };
}

/** Local wall-clock minute of a Date (0–1439), in the device time zone. */
export const minuteOfDay = (d: Date): number => d.getHours() * 60 + d.getMinutes();

/** 'HH:MM' (24 h, 00:00–23:59) → minute of day; anything else throws. */
export function parseClock(hhmm: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) throw new Error(`not a 24 h HH:MM time: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Minute of day → 'HH:MM' (24 h, zero-padded). The UI formats 12 h for display if it wants. */
export function formatClock(minute: number): string {
  if (!Number.isInteger(minute) || minute < 0 || minute > 1439) throw new Error(`not a minute of day: ${minute}`);
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/** target − total per macro; negative means over. */
export function remaining(total: Macros, target: Macros): Macros {
  return {
    kcal: target.kcal - total.kcal,
    protein_g: target.protein_g - total.protein_g,
    carbs_g: target.carbs_g - total.carbs_g,
    fat_g: target.fat_g - total.fat_g,
  };
}
