import type { Bodyweight, Goal, Sex, Targets } from './schemas';
import type { Macros } from './totals';
import { movingAverage } from './trend';

/** Mifflin-St Jeor resting energy, kcal/day. */
export function bmr({ sex, kg, heightCm, age }: { sex: Sex; kg: number; heightCm: number; age: number }): number {
  return 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

// ponytail: only birth_year is stored, so this can be a year high before the birthday; store a birth date if it matters.
export function ageFromBirthYear(birthYear: number, today: string): number {
  return Number(today.slice(0, 4)) - birthYear;
}

/** The inverse of ageFromBirthYear: the birth year stored for someone `age` years old on `today`. */
export function birthYearFromAge(age: number, today: string): number {
  return Number(today.slice(0, 4)) - age;
}

export function tdee(bmrKcal: number, activityFactor: number): number {
  return bmrKcal * activityFactor;
}

/** Default split: protein 2.0 g/kg, fat 25% of kcal, carbs take the rest (never negative). */
export function macroSplit(kcal: number, kg: number): { protein_g: number; fat_g: number; carbs_g: number } {
  const protein = 2 * kg;
  const fatKcal = kcal * 0.25;
  const carbs = Math.max(0, (kcal - protein * 4 - fatKcal) / 4);
  return { protein_g: Math.round(protein), fat_g: Math.round(fatKcal / 9), carbs_g: Math.round(carbs) };
}

/** The target row in effect on `date`: latest effective_from ≤ date, tie → later updated_at. */
export function targetsForDate(rows: Targets[], date: string): Targets | undefined {
  let best: Targets | undefined;
  for (const row of rows) {
    if (row.deleted_at !== null || row.effective_from > date) continue;
    if (
      !best ||
      row.effective_from > best.effective_from ||
      (row.effective_from === best.effective_from && Date.parse(row.updated_at) > Date.parse(best.updated_at))
    ) {
      best = row;
    }
  }
  return best;
}

/** Pace when a cut or bulk has no rate stored: 0.5% of bodyweight a week. */
export const DEFAULT_RATE_PCT = 0.5;
/** No suggestion goes below this many kcal a day. */
export const MIN_KCAL = 1200;
/** Energy in a kg of bodyweight change, the usual rule of thumb. */
const KCAL_PER_KG = 7700;
/** The weekly check-in stays quiet below this many kcal/day and never moves more than the cap. */
const DEADBAND_KCAL = 30;
const MAX_NUDGE_KCAL = 150;

/** Planned bodyweight change in kg a week: negative on a cut, 0 when maintaining. */
export function expectedWeeklyKg(goal: Goal, kg: number, ratePct: number | null): number {
  if (goal === 'maintain') return 0;
  const kgWk = (kg * (ratePct ?? DEFAULT_RATE_PCT)) / 100;
  return goal === 'cut' ? -kgWk : kgWk;
}

/** kcal/day added to TDEE for the goal: the weekly change spread over 7 days at 7,700 kcal/kg. */
export function goalCalorieOffset(goal: Goal, kg: number, ratePct: number | null): number {
  if (goal === 'maintain') return 0;
  const off = Math.round(Math.abs(expectedWeeklyKg(goal, kg, ratePct) * KCAL_PER_KG) / 7);
  return goal === 'cut' ? -off : off;
}

/** Whole kcal floored at MIN_KCAL, split by `macroSplit`. */
export function macrosForKcal(kcal: number, kg: number): Macros {
  const k = Math.max(MIN_KCAL, Math.round(kcal));
  return { kcal: k, ...macroSplit(k, kg) };
}

export type TrendAdjustment = {
  /** kcal/day to add to the current target (0 inside the deadband). */
  deltaKcal: number;
  currentAvgKg: number;
  prevAvgKg: number;
  actualWeeklyKg: number;
  expectedWeeklyKg: number;
};

const dayNumber = (date: string) => Date.parse(date) / 86_400_000;

/**
 * The weekly check-in: mean weight of the 7 days ending `today` against the 7 before, compared with the goal's
 * planned change. Undefined until each window has weigh-ins on at least 3 different days.
 */
export function weeklyTrendAdjustment({
  goal,
  ratePct,
  bodyweightRows,
  today,
}: {
  goal: Goal;
  ratePct: number | null;
  bodyweightRows: Bodyweight[];
  today: string;
}): TrendAdjustment | undefined {
  const end = dayNumber(today);
  // Every row of a window is within 7 days of its last date, so movingAverage's last point is the window's mean.
  const window = (last: number) => movingAverage(bodyweightRows.filter((r) => dayNumber(r.date) > last - 7 && dayNumber(r.date) <= last));
  const cur = window(end);
  const prev = window(end - 7);
  if (cur.length < 3 || prev.length < 3) return undefined;
  const currentAvgKg = cur.at(-1)!.kg;
  const prevAvgKg = prev.at(-1)!.kg;
  const actualWeeklyKg = currentAvgKg - prevAvgKg;
  const expected = expectedWeeklyKg(goal, currentAvgKg, ratePct);
  const raw = Math.round(((expected - actualWeeklyKg) * KCAL_PER_KG) / 7);
  const deltaKcal = Math.abs(raw) < DEADBAND_KCAL ? 0 : Math.max(-MAX_NUDGE_KCAL, Math.min(MAX_NUDGE_KCAL, raw));
  return { deltaKcal, currentAvgKg, prevAvgKg, actualWeeklyKg, expectedWeeklyKg: expected };
}
