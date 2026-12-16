import { bestSets, detectPRs, e1rm } from './lifts';
import type { Bodyweight, Exercise, Food, FoodLog, Meal, Targets, WorkoutSession, WorkoutSet } from './schemas';
import { addDays } from './streaks';
import { targetsForDate } from './targets';
import { type Macros, summarizeDay } from './totals';
import { movingAverage } from './trend';

// Dates are local `YYYY-MM-DD` days; `today` is passed in, so nothing here reads the clock.

/** A session with the local date it started on (the caller knows the time zone) and its sets. */
export type DatedSession = { date: string; session: WorkoutSession; sets: WorkoutSet[] };

/** 0 = Monday … 6 = Sunday; `YYYY-MM-DD` parses as UTC midnight. */
const weekday = (date: string) => (new Date(Date.parse(date)).getUTCDay() + 6) % 7;
const mondayOf = (date: string) => addDays(date, -weekday(date));
const zero = (): Macros => ({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
const KEYS = ['kcal', 'protein_g', 'carbs_g', 'fat_g'] as const;
const mean = (sum: Macros, n: number): Macros | null => (n === 0 ? null : { kcal: sum.kcal / n, protein_g: sum.protein_g / n, carbs_g: sum.carbs_g / n, fat_g: sum.fat_g / n });
const live = (s: DatedSession) => s.session.deleted_at === null && s.session.ended_at !== null;
const byStart = (a: DatedSession, b: DatedSession) => Date.parse(a.session.started_at) - Date.parse(b.session.started_at);

// ─── Bodyweight ─────────────────────────────────────────────────────────────

export type BodyweightRange = '30d' | '90d' | '1y' | 'all';
const RANGE_DAYS: Record<Exclude<BodyweightRange, 'all'>, number> = { '30d': 30, '90d': 90, '1y': 365 };

export type BodyweightSeries = { points: { date: string; kg: number }[]; average: { date: string; kg: number }[] };

/**
 * Live weigh-ins dated in the range (today and the days before it), oldest first, and the 7-day moving
 * average over every weigh-in cut to the same range, so the first point's average still sees the week before.
 */
export function bodyweightSeries(rows: Bodyweight[], range: BodyweightRange, today: string): BodyweightSeries {
  const from = range === 'all' ? '' : addDays(today, 1 - RANGE_DAYS[range]);
  const inRange = (d: string) => d >= from && d <= today;
  const points = rows
    .filter((r) => r.deleted_at === null && inRange(r.date))
    .sort((a, b) => a.date.localeCompare(b.date) || Date.parse(a.updated_at) - Date.parse(b.updated_at))
    .map(({ date, kg }) => ({ date, kg }));
  return { points, average: movingAverage(rows).filter((p) => inRange(p.date)) };
}

// ─── Macro adherence ────────────────────────────────────────────────────────

export type WeekAdherence = {
  /** The week's Monday. */
  weekStart: string;
  /** Days with a live entry under a live meal. */
  daysLogged: number;
  /** Mean daily intake over the logged days. */
  avg: Macros | null;
  /** Mean of each logged day's target (`targetsForDate`), over the logged days that have one. */
  target: Macros | null;
  daysWithTarget: number;
  /** Logged days whose kcal is within ±10% of that day's kcal target. */
  daysOnTarget: number;
  /** daysOnTarget / daysWithTarget; null with no target. Unlogged days never count against it. */
  adherence: number | null;
};

/** ±10%: one apple or a skipped snack either side of a 2,000 kcal target. */
const onTarget = (kcal: number, target: number) => Math.abs(kcal - target) * 10 <= target;

/** One row per Mon–Sun week, oldest first, the last one holding `today`; days after today are ignored. */
export function weeklyAdherence({
  meals,
  logs,
  foods,
  targets,
  today,
  weeks = 8,
}: {
  meals: Meal[];
  logs: FoodLog[];
  foods: Map<string, Food>;
  targets: Targets[];
  today: string;
  weeks?: number;
}): WeekAdherence[] {
  const first = addDays(mondayOf(today), -7 * (weeks - 1));
  const byDate = new Map<string, FoodLog[]>();
  for (const l of logs) {
    if (l.deleted_at !== null || l.date < first || l.date > today) continue;
    byDate.set(l.date, [...(byDate.get(l.date) ?? []), l]);
  }
  const out = Array.from({ length: weeks }, (_, i): WeekAdherence & { sum: Macros; targetSum: Macros } => ({
    weekStart: addDays(first, 7 * i), daysLogged: 0, avg: null, target: null, daysWithTarget: 0, daysOnTarget: 0, adherence: null,
    sum: zero(), targetSum: zero(),
  }));
  for (const [date, dayLogs] of byDate) {
    const day = summarizeDay(meals, dayLogs, foods, date);
    if (day.meals.length === 0) continue; // every entry sat under a deleted meal
    const w = out[Math.round((Date.parse(mondayOf(date)) - Date.parse(first)) / (7 * 86_400_000))]!;
    w.daysLogged++;
    for (const k of KEYS) w.sum[k] += day.total[k];
    const t = targetsForDate(targets, date);
    if (!t) continue;
    w.daysWithTarget++;
    for (const k of KEYS) w.targetSum[k] += t[k];
    if (onTarget(day.total.kcal, t.kcal)) w.daysOnTarget++;
  }
  return out.map(({ sum, targetSum, ...w }) => ({
    ...w,
    avg: mean(sum, w.daysLogged),
    target: mean(targetSum, w.daysWithTarget),
    adherence: w.daysWithTarget === 0 ? null : w.daysOnTarget / w.daysWithTarget,
  }));
}

// ─── Volume per muscle ──────────────────────────────────────────────────────

export type Volume = { sets: number; kg: number };
export type MuscleVolume = { muscle: string; thisWeek: Volume; average: Volume };

/**
 * Working sets (non-warm-up, live) and tonnage (Σ kg × reps) per primary muscle in finished live sessions:
 * this week (Monday to today) against the mean of the `weeks` full weeks before it. Most sets this week first.
 */
export function weeklyVolume(sessions: DatedSession[], exercisesById: Map<string, Exercise>, today: string, weeks = 4): MuscleVolume[] {
  const monday = mondayOf(today);
  const from = addDays(monday, -7 * weeks);
  const byMuscle = new Map<string, { now: Volume; before: Volume }>();
  for (const s of sessions) {
    if (!live(s) || s.date < from || s.date > today) continue;
    for (const set of s.sets) {
      if (set.deleted_at !== null || set.is_warmup) continue;
      const ex = exercisesById.get(set.exercise_id);
      if (!ex) throw new Error(`workout_set ${set.id} references missing exercise ${set.exercise_id}`);
      let v = byMuscle.get(ex.primary_muscle);
      if (!v) byMuscle.set(ex.primary_muscle, (v = { now: { sets: 0, kg: 0 }, before: { sets: 0, kg: 0 } }));
      const bucket = s.date >= monday ? v.now : v.before;
      bucket.sets++;
      bucket.kg += set.kg * set.reps;
    }
  }
  return [...byMuscle]
    .map(([muscle, v]) => ({ muscle, thisWeek: v.now, average: { sets: v.before.sets / weeks, kg: v.before.kg / weeks } }))
    .sort((a, b) => b.thisWeek.sets - a.thisWeek.sets || b.average.sets - a.average.sets || a.muscle.localeCompare(b.muscle));
}

// ─── Strength ───────────────────────────────────────────────────────────────

export type LiftPoint = { date: string; e1rm: number; kg: number; pr: boolean };
export type LiftProgress = {
  exercise_id: string;
  /** One per finished session with a working set of the lift, oldest first. */
  points: LiftPoint[];
  bestE1rm: { value: number; date: string };
  heaviest: { kg: number; date: string };
};

/**
 * Per lift, each session's best e1RM and heaviest working set (core `bestSets`), flagged when `detectPRs`
 * finds a PR against every earlier session (the first session is the baseline), with the all-time bests
 * (a tie keeps the earlier one). Most-logged lift first.
 */
export function strengthProgress(sessions: DatedSession[]): LiftProgress[] {
  // ponytail: detectPRs rescans the history each session, O(sessions × sets); fine for years of one person's training.
  const history: WorkoutSet[] = [];
  const lifts = new Map<string, LiftProgress>();
  for (const s of sessions.filter(live).sort(byStart)) {
    const sets = s.sets.filter((x) => x.deleted_at === null);
    const prs = new Set(detectPRs(history, sets).map((p) => p.exercise_id));
    for (const [id, best] of bestSets(sets)) {
      const point = { date: s.date, e1rm: e1rm(best.e1rm.kg, best.e1rm.reps), kg: best.weight.kg, pr: prs.has(id) };
      const lift = lifts.get(id);
      if (!lift) {
        lifts.set(id, { exercise_id: id, points: [point], bestE1rm: { value: point.e1rm, date: s.date }, heaviest: { kg: point.kg, date: s.date } });
        continue;
      }
      lift.points.push(point);
      if (point.e1rm > lift.bestE1rm.value) lift.bestE1rm = { value: point.e1rm, date: s.date };
      if (point.kg > lift.heaviest.kg) lift.heaviest = { kg: point.kg, date: s.date };
    }
    history.push(...sets);
  }
  return [...lifts.values()].sort((a, b) => b.points.length - a.points.length || a.exercise_id.localeCompare(b.exercise_id));
}
