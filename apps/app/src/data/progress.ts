import {
  addDays,
  type Bodyweight,
  type BodyweightRange,
  bodyweightSeries,
  type BodyweightSeries,
  type DatedSession,
  type Exercise,
  type Food,
  type LiftProgress,
  type MuscleVolume,
  strengthProgress,
  type Targets,
  type UnitPref,
  type WeekAdherence,
  weeklyAdherence,
  weeklyVolume,
} from '@kiln/core';
import { and, eq, gte, isNull } from 'drizzle-orm';

import { exercise, food, food_log, meal, targets as targetsTable, workout_session, workout_set } from '../db/schema';
import { type Db, localDate, toLocalDate } from './rows';
import { listBodyweight, loadProfile } from './targets';

// Reads the local db like loadDay: it only ever holds the signed-in user's rows (wiped on sign-out) plus seeds.

export const RANGES: readonly BodyweightRange[] = ['30d', '90d', '1y'];

/** Live sessions (finished or not), each with its live sets and the local date it started on. */
export async function loadDatedSessions(db: Db): Promise<DatedSession[]> {
  const sessions = await db.select().from(workout_session).where(isNull(workout_session.deleted_at));
  const sets = await db.select().from(workout_set).where(isNull(workout_set.deleted_at));
  const bySession = new Map(sessions.map((s): [string, DatedSession] => [s.id, { date: toLocalDate(new Date(s.started_at)), session: s, sets: [] }]));
  for (const s of sets) bySession.get(s.session_id)?.sets.push(s);
  return [...bySession.values()];
}

/** Every exercise, deleted ones too: a set logged before the delete keeps its name and muscle. */
export async function loadExercisesById(db: Db): Promise<Map<string, Exercise>> {
  return new Map((await db.select().from(exercise)).map((e) => [e.id, e]));
}

/** Live entries dated on or after `from` with their foods (deleted foods included: history stays right). */
export async function loadLogsSince(db: Db, from: string) {
  const rows = await db
    .select({ log: food_log, food })
    .from(food_log)
    .leftJoin(food, eq(food.id, food_log.food_id))
    .where(and(isNull(food_log.deleted_at), gte(food_log.date, from)));
  const meals = await db.select().from(meal).where(gte(meal.date, from)); // deleted too: core skips their logs
  const foods = new Map(rows.flatMap((r) => (r.food ? [[r.food.id, r.food as Food] as const] : [])));
  return { logs: rows.map((r) => r.log), meals, foods };
}

export type Lift = LiftProgress & { name: string };
export type Progress = {
  today: string;
  unit: UnitPref;
  bodyweight: Record<BodyweightRange, BodyweightSeries>;
  /** Latest weigh-in and the 7-day average ending on it. */
  latest: { date: string; kg: number; avgKg: number } | undefined;
  adherence: WeekAdherence[];
  volume: MuscleVolume[];
  lifts: Lift[];
};

/** Everything the Progress tab draws, computed by core. */
export async function loadProgress(db: Db, today = localDate()): Promise<Progress> {
  const [profile, weights, dated, exercises, nutrition, targetRows] = await Promise.all([
    loadProfile(db),
    listBodyweight(db),
    loadDatedSessions(db),
    loadExercisesById(db),
    loadLogsSince(db, addDays(today, -7 * 8 - 6)), // a little more than the 8 weeks core looks at
    db.select().from(targetsTable).where(isNull(targetsTable.deleted_at)) as Promise<Targets[]>,
  ]);
  const series = (r: BodyweightRange) => bodyweightSeries(weights as Bodyweight[], r, today);
  const all = series('all');
  const last = all.points.at(-1);
  return {
    today,
    unit: profile?.unit_pref ?? 'kg',
    bodyweight: { '30d': series('30d'), '90d': series('90d'), '1y': series('1y'), all },
    latest: last && { date: last.date, kg: last.kg, avgKg: all.average.at(-1)!.kg },
    adherence: weeklyAdherence({ ...nutrition, targets: targetRows, today }),
    volume: weeklyVolume(dated, exercises, today),
    lifts: strengthProgress(dated).map((l) => ({ ...l, name: exercises.get(l.exercise_id)?.name ?? 'Exercise' })),
  };
}
