import { z } from 'zod';

import { unitPrefSchema } from './schemas';
import { addDays } from './streaks';
import { lbToKg } from './units';

// One exercise's finished-session history, in local dates. Bounds match workout_set (reps 0–1000,
// kg 0–2000, RPE 1–10): NaN and Infinity are rejected before any math runs.
const setSchema = z.object({
  reps: z.int().min(0).max(1000),
  kg: z.number().min(0).max(2000),
  rpe: z.number().min(1).max(10).nullish(),
  is_warmup: z.boolean().optional(),
});
const historySchema = z.array(z.object({ date: z.iso.date(), sets: z.array(setSchema) }));

export type HistorySet = z.input<typeof setSchema>;
export type ExerciseSessionHistory = { date: string; sets: readonly HistorySet[] };

type Working = { date: string; work: HistorySet[] };

/** Sessions on or before `today` with at least one working (non-warm-up) set, oldest first (stable). */
function workingSessions(history: readonly ExerciseSessionHistory[], today: string): Working[] {
  addDays(today, 0); // validates `today`
  return historySchema
    .parse(history)
    .filter((h) => h.date <= today)
    .map((h) => ({ date: h.date, work: h.sets.filter((s) => !s.is_warmup) }))
    .filter((s) => s.work.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

const reps = (sets: readonly HistorySet[]) => sets.reduce((sum, s) => sum + s.reps, 0);
const topReps = (sets: readonly HistorySet[]) => Math.max(...sets.map((s) => s.reps));
const topKg = (sets: readonly HistorySet[]) => Math.max(...sets.map((s) => s.kg));
const round1 = (n: number) => Math.round(n * 10) / 10;

export type WeeklyRepChange = {
  latest: { date: string; reps: number };
  /** `week`: the newest session 7–13 days before the latest; else `session`: the newest earlier day. */
  previous: { date: string; reps: number; basis: 'week' | 'session' } | null;
  /** Working reps of the latest session minus the previous one's, over the first N working sets of each (N = the fewer). */
  delta: number | null;
  /** The best session's working reps in each 7-day window ending today, 3, 2, 1 and 0 weeks back (oldest first); null = none. */
  weeks: (number | null)[];
  /** Newest filled week minus the oldest filled week; null with fewer than two. */
  fourWeekDelta: number | null;
};

/**
 * Week-to-week working reps for one exercise. The latest session may be today's, still in progress: comparing
 * set for set keeps a half-done session honest against last week's first sets. Undefined with no working sets.
 */
export function weeklyRepChange(history: readonly ExerciseSessionHistory[], today: string): WeeklyRepChange | undefined {
  const all = workingSessions(history, today);
  const latest = all.at(-1);
  if (!latest) return undefined;
  const earlier = all.filter((s) => s.date < latest.date);
  const lastWeek = earlier.filter((s) => s.date <= addDays(latest.date, -7) && s.date >= addDays(latest.date, -13)).at(-1);
  const prev = lastWeek ?? earlier.at(-1);
  const n = Math.min(prev?.work.length ?? 0, latest.work.length);

  const weeks = [3, 2, 1, 0].map((i) => {
    const to = addDays(today, -7 * i);
    const from = addDays(to, -6);
    const inWeek = all.filter((s) => s.date >= from && s.date <= to).map((s) => reps(s.work));
    return inWeek.length ? Math.max(...inWeek) : null;
  });
  const filled = weeks.filter((w) => w !== null);

  return {
    latest: { date: latest.date, reps: reps(latest.work) },
    previous: prev ? { date: prev.date, reps: reps(prev.work), basis: lastWeek ? 'week' : 'session' } : null,
    delta: prev ? reps(latest.work.slice(0, n)) - reps(prev.work.slice(0, n)) : null,
    weeks,
    fourWeekDelta: filled.length >= 2 ? filled.at(-1)! - filled[0]! : null,
  };
}

export type OverloadOptions = { today: string; targetReps?: number | null; equipment?: string | null; unit: 'kg' | 'lb' };
export type OverloadSuggestion = {
  action: 'increase' | 'hold';
  currentKg: number;
  suggestedKg: number;
  deltaKg: number;
  /** Bodyweight at 0 kg adds a rep in place of weight. */
  deltaReps: number;
  /** Lower-case, short: the UI puts it after "Try 102.5 kg (+2.5) · ". */
  reason: string;
};

const optionsSchema = z.object({
  today: z.iso.date(),
  targetReps: z.int().min(1).max(1000).nullish(),
  equipment: z.string().nullish(),
  unit: unitPrefSchema,
});

const MAX_RPE = 8.5;
/** A session counts as "at the current weight" when its top working set is within 5% of it. */
const NEAR = 0.05;
const LIGHT = new Set(['dumbbell', 'cable', 'kettlebell']);

/**
 * Plate-friendly steps: the smallest jump a typical gym can load. Barbell, machine, smith and anything else:
 * a pair of 1.25 kg plates (+2.5 kg) or of 2.5 lb plates (+5 lb). Dumbbell, cable and kettlebell: the next
 * fixed increment, +1.25 kg or +2.5 lb. The lb steps are stored in kg.
 */
function step(equipment: string | null | undefined, unit: 'kg' | 'lb'): number {
  const light = LIGHT.has(equipment ?? '');
  if (unit === 'lb') return lbToKg(light ? 2.5 : 5);
  return light ? 1.25 : 2.5;
}

/**
 * Monthly progressive overload over working sets in [today − 30 days, today]. The current weight is the top
 * working set of the latest session; a session is "at weight" when its top set is within 5% of it, and only
 * its sets within 5% count (back-off sets don't). Increase when there are 2+ sessions at weight, the last two
 * average a logged RPE ≤ 8.5 (or log none), and either (a) every set of the last two hit `targetReps`, or
 * (b) top-set reps rose 2+ from the month's first such session and didn't dip last time. Else hold, saying why.
 * Undefined with no working sets in the window.
 */
export function monthlyOverloadSuggestion(
  history: readonly ExerciseSessionHistory[],
  options: OverloadOptions,
): OverloadSuggestion | undefined {
  const { today, targetReps, equipment, unit } = optionsSchema.parse(options);
  const month = workingSessions(history, today).filter((s) => s.date >= addDays(today, -30));
  const latest = month.at(-1);
  if (!latest) return undefined;

  const currentKg = topKg(latest.work);
  const near = (kg: number) => Math.abs(kg - currentKg) <= currentKg * NEAR;
  const atWeight = month.filter((s) => near(topKg(s.work))).map((s) => s.work.filter((x) => near(x.kg)));
  const hold = (reason: string): OverloadSuggestion => ({ action: 'hold', currentKg, suggestedKg: currentKg, deltaKg: 0, deltaReps: 0, reason });

  if (atWeight.length < 2) return hold('one session at this weight so far');
  const [prev, last] = atWeight.slice(-2) as [HistorySet[], HistorySet[]];
  const rpes = [...prev, ...last].flatMap((s) => (s.rpe == null ? [] : [s.rpe]));
  const avgRpe = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : 0;
  if (avgRpe > MAX_RPE) return hold(`RPE ${round1(avgRpe)} is high`);

  const gain = topReps(last) - topReps(atWeight[0]!);
  const dipped = topReps(last) < topReps(prev);
  let reason: string;
  if (targetReps != null && [prev, last].every((sets) => sets.every((s) => s.reps >= targetReps))) reason = 'hit target 2×';
  else if (gain >= 2 && !dipped) reason = `+${gain} reps this month`;
  else if (dipped) return hold('reps dipped last time');
  else return hold(targetReps != null ? `building toward ${targetReps} reps` : 'building reps at this weight');

  if (equipment === 'bodyweight' && currentKg === 0) return { action: 'increase', currentKg, suggestedKg: 0, deltaKg: 0, deltaReps: 1, reason };
  const suggestedKg = Math.min(2000, currentKg + step(equipment, unit));
  return { action: 'increase', currentKg, suggestedKg, deltaKg: suggestedKg - currentKg, deltaReps: 0, reason };
}
