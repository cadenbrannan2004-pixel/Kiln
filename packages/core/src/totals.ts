import type { Food, FoodLog, Slot } from './schemas';

/** Energy and macros, unrounded (the UI rounds for display). */
export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

const zero = (): Macros => ({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });

function add(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein_g: a.protein_g + b.protein_g, carbs_g: a.carbs_g + b.carbs_g, fat_g: a.fat_g + b.fat_g };
}

export function entryMacros(food: Food, grams: number): Macros {
  const k = grams / 100;
  return { kcal: food.kcal_100g * k, protein_g: food.protein_100g * k, carbs_g: food.carbs_100g * k, fat_g: food.fat_100g * k };
}

/**
 * One day's totals from its non-deleted logs. A soft-deleted food still counts (history stays right);
 * a missing food throws, because it means a sync bug, not user data.
 */
export function dailyTotals(
  logs: FoodLog[],
  foodsById: Map<string, Food>,
  date: string,
): { total: Macros; bySlot: Record<Slot, Macros> } {
  const bySlot: Record<Slot, Macros> = { breakfast: zero(), lunch: zero(), dinner: zero(), snack: zero() };
  let total = zero();
  for (const log of logs) {
    if (log.date !== date || log.deleted_at !== null) continue;
    const food = foodsById.get(log.food_id);
    if (!food) throw new Error(`food_log ${log.id} references missing food ${log.food_id}`);
    const m = entryMacros(food, log.grams);
    bySlot[log.slot] = add(bySlot[log.slot], m);
    total = add(total, m);
  }
  return { total, bySlot };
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
