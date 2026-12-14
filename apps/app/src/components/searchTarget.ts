import { mealSchema, parseClock } from '@kiln/core';

import type { MealTarget } from '../data/log';

type Param = string | string[] | undefined;
const one = (p: Param) => (Array.isArray(p) ? p[0] : p);

/**
 * The meal a search adds to, from its route: `?meal=<id>` (an existing meal) or
 * `?date=YYYY-MM-DD&at=HH:MM` (start one). Anything else is null, so a broken link adds nothing.
 */
export function targetFromParams(params: { meal?: Param; date?: Param; at?: Param }): MealTarget | null {
  const meal = one(params.meal);
  if (meal) return mealSchema.shape.id.safeParse(meal).success ? { meal_id: meal } : null;
  const date = one(params.date);
  const at = one(params.at);
  if (!date || !at || !mealSchema.shape.date.safeParse(date).success) return null;
  try {
    return { date, minute_of_day: parseClock(at) };
  } catch {
    return null;
  }
}
