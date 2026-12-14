import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { loadDay, resolveMeal } from '../data/log';
import { dbReady } from '../db/client';
import { formatClock12 } from './dates';
import { mealLabel } from './MealSection';
import { targetFromParams } from './searchTarget';

/**
 * The meal a food goes into, read from the route (`?meal=<id>` or `?date=&at=`), with its label
 * ("Meal 2 · 12:30 PM", "New meal · 6:42 PM") or why the link can't be used. `params` are the route's
 * own, to pass the same target on to the next screen.
 */
export function useMealTarget(userId: string) {
  const { meal, date, at } = useLocalSearchParams<{ meal?: string; date?: string; at?: string }>();
  const target = useMemo(() => targetFromParams({ meal, date, at }), [meal, date, at]);
  // For a link to an existing meal: its label, or null when it no longer exists.
  const [found, setFound] = useState<{ id: string; label: string | null } | null>(null);

  useEffect(() => {
    if (!target || !('meal_id' in target)) return;
    let live = true;
    void (async () => {
      let l: string | null = null;
      try {
        const db = await dbReady;
        const { meal: m } = await resolveMeal(db, userId, target);
        const summary = (await loadDay(db, m.date)).meals.find((s) => s.meal.id === m.id);
        if (summary) l = mealLabel(summary);
      } catch {
        // a missing or deleted meal: l stays null
      }
      if (live) setFound({ id: target.meal_id, label: l });
    })();
    return () => {
      live = false;
    };
  }, [target, userId]);

  // Derived from the current target, so a changed link never shows the last one's label or error.
  const existing = target && 'meal_id' in target ? (found?.id === target.meal_id ? found : undefined) : undefined;
  const label = !target ? null : 'meal_id' in target ? (existing?.label ?? null) : `New meal · ${formatClock12(target.minute_of_day)}`;
  const linkError = !target
    ? 'This link does not say which meal to add to.'
    : existing && existing.label === null
      ? 'This meal no longer exists.'
      : null;

  const params = Object.fromEntries(Object.entries({ meal, date, at }).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
  return { target, label, linkError, params };
}
