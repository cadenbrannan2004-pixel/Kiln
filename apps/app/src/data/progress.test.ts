import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { bodyweight } from '../db/schema';
import { EXERCISE_SEED } from './exerciseSeed';
import { deleteFood, saveFood } from './foods';
import { deleteLog, logFood } from './log';
import { loadProgress } from './progress';
import { type Db } from './rows';
import { logBodyweight, saveProfile, setTargets } from './targets';
import { testDb } from './test-db';
import { deleteSet, discardSession, finishSession, logSet, seedExercises, startSession } from './training';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const bench = EXERCISE_SEED.find((e) => e.name === 'Barbell Bench Press')!;
const TODAY = '2026-12-16'; // a Wednesday
let db: Db;
const at = (iso: string) => vi.setSystemTime(Date.parse(iso));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at('2026-12-01T12:00:00Z');
  db = testDb();
  await seedExercises(db);
});
afterEach(() => {
  vi.useRealTimers();
});

it('is calm on an empty db: kg, no weigh-ins, 8 empty weeks, no volume or lifts', async () => {
  const p = await loadProgress(db, TODAY);
  expect(p).toMatchObject({ today: TODAY, unit: 'kg', latest: undefined, volume: [], lifts: [] });
  expect(p.bodyweight['30d']).toEqual({ points: [], average: [] });
  expect(p.adherence).toHaveLength(8);
  expect(p.adherence.every((w) => w.daysLogged === 0 && w.adherence === null)).toBe(true);
});

it('computes every chart from live rows only', async () => {
  await saveProfile(db, user, { unit_pref: 'lb' });

  // Weigh-ins: one deleted, one before the 30-day cut.
  await logBodyweight(db, user, '2026-11-01', 84);
  await logBodyweight(db, user, '2026-12-14', 82);
  await logBodyweight(db, user, TODAY, 80);
  const gone = await logBodyweight(db, user, '2026-12-15', 99);
  await db.update(bodyweight).set({ deleted_at: '2026-12-15T00:00:00Z' }).where(eq(bodyweight.id, gone.id));

  // 2000 kcal on Monday from a food deleted afterwards (still counts), plus a deleted entry.
  await setTargets(db, user, { effective_from: '2026-12-01', kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60 });
  const f = await saveFood(db, user, { source: 'custom', source_id: null, name: 'Mix', brand: null, serving_g: null, kcal_100g: 100, protein_100g: 10, carbs_100g: 10, fat_100g: 2 });
  await logFood(db, user, { date: '2026-12-14', minute_of_day: 480 }, { food_id: f.id, grams: 2000 });
  const extra = await logFood(db, user, { date: '2026-12-14', minute_of_day: 720 }, { food_id: f.id, grams: 900 });
  await deleteLog(db, extra.log.id);
  await deleteFood(db, f.id);

  // Bench: a baseline on Dec 8, a PR on Dec 14 (a warm-up and a deleted set skipped), then a discarded and an unfinished session.
  at('2026-12-08T12:00:00Z');
  const s1 = await startSession(db, user);
  await logSet(db, user, { session_id: s1.id, exercise_id: bench.id, kg: 100, reps: 5 });
  await finishSession(db, user, s1.id);
  at('2026-12-14T12:00:00Z');
  const s2 = await startSession(db, user);
  await logSet(db, user, { session_id: s2.id, exercise_id: bench.id, kg: 60, reps: 5, is_warmup: true });
  await logSet(db, user, { session_id: s2.id, exercise_id: bench.id, kg: 105, reps: 5 });
  await logSet(db, user, { session_id: s2.id, exercise_id: bench.id, kg: 100, reps: 5 });
  const dropped = await logSet(db, user, { session_id: s2.id, exercise_id: bench.id, kg: 300, reps: 5 });
  await deleteSet(db, user, dropped.id);
  await finishSession(db, user, s2.id);
  at('2026-12-15T12:00:00Z');
  const s3 = await startSession(db, user);
  await logSet(db, user, { session_id: s3.id, exercise_id: bench.id, kg: 200, reps: 5 });
  await discardSession(db, user, s3.id);
  const s4 = await startSession(db, user);
  await logSet(db, user, { session_id: s4.id, exercise_id: bench.id, kg: 200, reps: 5 });

  const p = await loadProgress(db, TODAY);
  expect(p.unit).toBe('lb');
  expect(p.latest).toEqual({ date: TODAY, kg: 80, avgKg: 81 });
  expect(p.bodyweight['30d'].points).toEqual([{ date: '2026-12-14', kg: 82 }, { date: TODAY, kg: 80 }]);
  expect(p.bodyweight['90d'].points).toHaveLength(3);

  expect(p.adherence.at(-1)).toMatchObject({ weekStart: '2026-12-14', daysLogged: 1, daysOnTarget: 1, adherence: 1 });
  expect(p.adherence.at(-1)!.avg!.kcal).toBe(2000);

  expect(p.volume).toEqual([{ muscle: bench.primary_muscle, thisWeek: { sets: 2, kg: 1025 }, average: { sets: 0.25, kg: 125 } }]);

  expect(p.lifts).toHaveLength(1);
  expect(p.lifts[0]).toMatchObject({ name: 'Barbell Bench Press', heaviest: { kg: 105, date: '2026-12-14' } });
  expect(p.lifts[0]!.points.map((x) => x.pr)).toEqual([false, true]);
});
