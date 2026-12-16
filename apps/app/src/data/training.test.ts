import { exerciseSchema } from '@kiln/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { exercise, workout_set, workout_template_item } from '../db/schema';
import { EXERCISE_SEED } from './exerciseSeed';
import { type Db } from './rows';
import { testDb } from './test-db';
import {
  createCustomExercise,
  deleteExercise,
  deleteSet,
  deleteWorkoutTemplate,
  discardSession,
  exerciseProgressHistory,
  finishSession,
  getActiveSession,
  getSessionDetail,
  getWorkoutTemplate,
  listExercises,
  listRecentSessions,
  listWorkoutTemplates,
  logSet,
  previousPerformanceForExercise,
  saveWorkoutTemplate,
  seedExercises,
  sessionPrs,
  startSession,
  updateSet,
  workoutActivityByDay,
} from './training';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const id = (name: string) => EXERCISE_SEED.find((e) => e.name === name)!.id;
const bench = id('Barbell Bench Press');
const squat = id('Back Squat');
const curl = id('Barbell Curl');

let db: Db;
let clock = Date.parse('2026-12-14T10:00:00Z');
/** Each session starts a minute after the last, so "newest" is never a tie. */
const tick = () => vi.setSystemTime((clock += 60_000));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  tick();
  db = testDb();
  await seedExercises(db);
});
afterEach(() => {
  vi.useRealTimers();
});

/** A finished session with the given working sets of one exercise. */
async function pastSession(exerciseId: string, sets: [number, number][]) {
  tick();
  const s = await startSession(db, user);
  for (const [kg, reps] of sets) await logSet(db, user, { session_id: s.id, exercise_id: exerciseId, kg, reps });
  await finishSession(db, user, s.id);
  return s;
}

it('seed: ~100 unique, valid exercises covering every muscle group, idempotent', async () => {
  expect(EXERCISE_SEED.length).toBeGreaterThanOrEqual(90);
  expect(EXERCISE_SEED.length).toBeLessThanOrEqual(110);
  expect(new Set(EXERCISE_SEED.map((e) => e.id)).size).toBe(EXERCISE_SEED.length);
  expect(new Set(EXERCISE_SEED.map((e) => e.name.toLowerCase())).size).toBe(EXERCISE_SEED.length);
  for (const m of ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps', 'calves', 'core']) {
    expect(EXERCISE_SEED.filter((e) => e.primary_muscle === m).length, m).toBeGreaterThanOrEqual(3);
  }
  await seedExercises(db);
  const rows = await db.select().from(exercise);
  expect(rows).toHaveLength(EXERCISE_SEED.length);
  for (const r of rows) expect(exerciseSchema.parse(r).user_id).toBeNull();
});

it('listExercises filters by muscle and name, skips deleted, orders by name', async () => {
  const biceps = await listExercises(db, { muscle: 'biceps' });
  expect(biceps.every((e) => e.primary_muscle === 'biceps')).toBe(true);
  expect(biceps.map((e) => e.name)).toEqual([...biceps.map((e) => e.name)].sort());
  expect((await listExercises(db, { query: 'bench' })).map((e) => e.name)).toContain('Barbell Bench Press');
  expect(await listExercises(db, { query: '%' })).toEqual([]); // a literal percent, not a wildcard

  const mine = await createCustomExercise(db, user, { name: '  Landmine Press ', primary_muscle: 'shoulders', equipment: 'barbell' });
  expect(mine.name).toBe('Landmine Press');
  expect((await listExercises(db, { query: 'landmine' })).map((e) => e.id)).toEqual([mine.id]);
  await deleteExercise(db, user, mine.id);
  expect(await listExercises(db, { query: 'landmine' })).toEqual([]);
});

it('listExercises finds through typos, typed matches first, and keeps the muscle filter', async () => {
  const names = async (query: string, muscle?: string) => (await listExercises(db, { query, muscle })).map((e) => e.name);
  expect(await names('bnech press')).toEqual(expect.arrayContaining(['Barbell Bench Press', 'Dumbbell Bench Press']));
  expect(await names('sqaut')).toEqual(expect.arrayContaining(['Back Squat', 'Front Squat', 'Goblet Squat']));
  expect((await names('deadlft'))[0]).toBe('Deadlift');
  expect((await names('squat')).every((n) => /squat/i.test(n))).toBe(true); // typed matches only, no fuzzy extras
  expect(await names('bnech', 'triceps')).toEqual(['Close-Grip Bench Press']);
});

it('deleteExercise refuses seed rows and other users', async () => {
  await expect(deleteExercise(db, user, bench)).rejects.toThrow();
  const theirs = await createCustomExercise(db, crypto.randomUUID(), { name: 'Theirs', primary_muscle: 'core', equipment: null });
  await expect(deleteExercise(db, user, theirs.id)).rejects.toThrow();
  await expect(createCustomExercise(db, user, { name: ' ', primary_muscle: 'core', equipment: null })).rejects.toThrow();
});

it('saveWorkoutTemplate creates, then replaces items in a new order', async () => {
  const tid = await saveWorkoutTemplate(db, user, {
    name: 'Push',
    items: [
      { exercise_id: bench, target_sets: 3, target_reps: 5 },
      { exercise_id: squat, target_sets: 3, target_reps: 8 },
      { exercise_id: curl, target_sets: null, target_reps: null },
    ],
  });
  expect((await getWorkoutTemplate(db, tid))!.items.map((i) => i.exercise.id)).toEqual([bench, squat, curl]);

  await saveWorkoutTemplate(db, user, {
    id: tid,
    name: 'Push A',
    items: [
      { exercise_id: curl, target_sets: 2, target_reps: 12 },
      { exercise_id: bench, target_sets: 5, target_reps: 5 },
    ],
  });
  const t = (await getWorkoutTemplate(db, tid))!;
  expect(t.template.name).toBe('Push A');
  expect(t.items.map((i) => [i.exercise.id, i.item.position, i.item.target_sets])).toEqual([
    [curl, 0, 2],
    [bench, 1, 5],
  ]);
  const all = await db.select().from(workout_template_item).where(eq(workout_template_item.template_id, tid));
  expect(all.filter((i) => i.deleted_at !== null)).toHaveLength(3);
  expect((await listWorkoutTemplates(db)).map((v) => v.template.name)).toEqual(['Push A']);

  await expect(saveWorkoutTemplate(db, user, { id: crypto.randomUUID(), name: 'x', items: [] })).rejects.toThrow();
  // Another user can't replace or delete it, and its items stay.
  const other = crypto.randomUUID();
  await expect(saveWorkoutTemplate(db, other, { id: tid, name: 'x', items: [] })).rejects.toThrow();
  await expect(deleteWorkoutTemplate(db, other, tid)).rejects.toThrow();
  expect((await getWorkoutTemplate(db, tid))!.items).toHaveLength(2);
  await deleteWorkoutTemplate(db, user, tid);
  expect(await getWorkoutTemplate(db, tid)).toBeUndefined();
  expect(await listWorkoutTemplates(db)).toEqual([]);
});

it('session from a template: template blocks first with targets, then extras; one active at a time', async () => {
  const tid = await saveWorkoutTemplate(db, user, {
    name: 'Legs',
    items: [
      { exercise_id: squat, target_sets: 3, target_reps: 5, target_kg: 102.0582 },
      { exercise_id: bench, target_sets: 2, target_reps: 8 },
    ],
  });
  const s = await startSession(db, user, tid);
  expect((await getActiveSession(db))?.id).toBe(s.id);
  await expect(startSession(db, user)).rejects.toThrow();

  await logSet(db, user, { session_id: s.id, exercise_id: curl, kg: 30, reps: 10 });
  const a = await logSet(db, user, { session_id: s.id, exercise_id: squat, kg: 100, reps: 5, rpe: 8 });
  await logSet(db, user, { session_id: s.id, exercise_id: squat, kg: 60, reps: 5, is_warmup: true });
  expect(a.position).toBe(1);

  const d = await getSessionDetail(db, s.id);
  expect(d.template?.template.id).toBe(tid);
  expect(d.blocks.map((b) => [b.exercise.id, b.target_sets, b.target_kg, b.sets.length])).toEqual([
    [squat, 3, 102.0582, 2],
    [bench, 2, null, 0],
    [curl, null, null, 1],
  ]);
  expect(d.template?.items.map((i) => i.item.target_kg)).toEqual([102.0582, null]);
  await expect(saveWorkoutTemplate(db, user, { name: 'x', items: [{ exercise_id: squat, target_sets: null, target_reps: null, target_kg: 2000.01 }] })).rejects.toThrow();
  expect(d.blocks[0]!.sets[0]).toMatchObject({ kg: 100, rpe: 8, is_warmup: false });
  expect(d.blocks[0]!.sets[1]!.is_warmup).toBe(true);

  await updateSet(db, user, a.id, { kg: 102.5 });
  await deleteSet(db, user, d.blocks[2]!.sets[0]!.id);
  const d2 = await getSessionDetail(db, s.id);
  expect(d2.blocks[0]!.sets[0]!.kg).toBe(102.5);
  expect(d2.blocks.map((b) => b.exercise.id)).toEqual([squat, bench]);
  await expect(updateSet(db, crypto.randomUUID(), a.id, { kg: 1 })).rejects.toThrow();
  await expect(updateSet(db, user, a.id, { reps: -1 })).rejects.toThrow();

  const done = await finishSession(db, user, s.id, '  felt strong ');
  expect(done.notes).toBe('felt strong');
  expect(Date.parse(done.ended_at!)).toBeGreaterThanOrEqual(Date.parse(done.started_at));
  expect(await getActiveSession(db)).toBeUndefined();
  tick();
  await expect(startSession(db, user)).resolves.toBeDefined();
});

it('previousPerformanceForExercise: last finished session, skipping current and discarded', async () => {
  expect(await previousPerformanceForExercise(db, bench)).toBeNull();
  await pastSession(bench, [
    [80, 5],
    [80, 5],
  ]);
  const last = await pastSession(bench, [
    [85, 5],
    [85, 4],
  ]);
  const gone = await pastSession(bench, [[200, 1]]);
  await discardSession(db, user, gone.id);

  tick();
  const now = await startSession(db, user);
  await logSet(db, user, { session_id: now.id, exercise_id: bench, kg: 90, reps: 5 });
  const prev = (await previousPerformanceForExercise(db, bench, now.id))!;
  expect(prev.session.id).toBe(last.id);
  expect(prev.sets.map((s) => [s.kg, s.reps])).toEqual([
    [85, 5],
    [85, 4],
  ]);
  expect(await previousPerformanceForExercise(db, squat, now.id)).toBeNull();
});

it('sessionPrs: first session is the baseline, a heavier set later is a weight and e1RM PR', async () => {
  const first = await pastSession(bench, [[100, 5]]);
  expect(await sessionPrs(db, first.id)).toEqual([]);

  const second = await pastSession(bench, [
    [105, 5],
    [60, 10],
  ]);
  const prs = await sessionPrs(db, second.id);
  expect(prs.map((p) => [p.kind, p.value]).sort()).toEqual([
    ['e1rm', 105 * (1 + 5 / 30)],
    ['weight', 105],
  ]);
  // Tied best sets: the first one logged is the PR.
  const third = await pastSession(bench, [
    [110, 5],
    [110, 5],
  ]);
  const tied = await sessionPrs(db, third.id);
  const first110 = (await getSessionDetail(db, third.id)).blocks[0]!.sets[0]!.id;
  expect(tied.map((p) => p.set_id)).toEqual([first110, first110]);
  // A later session doesn't count as history for an earlier one.
  expect(await sessionPrs(db, first.id)).toEqual([]);
});

it('discardSession soft-deletes the session and its sets; listRecentSessions shows finished ones', async () => {
  const kept = await pastSession(squat, [
    [100, 5],
    [100, 5],
  ]);
  tick();
  const s = await startSession(db, user);
  await logSet(db, user, { session_id: s.id, exercise_id: squat, kg: 100, reps: 5 });
  expect((await listRecentSessions(db)).map((r) => r.session.id)).toEqual([kept.id]); // the active one isn't listed

  await expect(discardSession(db, crypto.randomUUID(), s.id)).rejects.toThrow();
  expect((await getSessionDetail(db, s.id)).blocks[0]!.sets).toHaveLength(1); // sets untouched

  await discardSession(db, user, s.id);
  expect(await getActiveSession(db)).toBeUndefined();
  const sets = await db.select().from(workout_set).where(eq(workout_set.session_id, s.id));
  expect(sets.every((x) => x.deleted_at !== null)).toBe(true);
  await expect(getSessionDetail(db, s.id)).rejects.toThrow();

  expect(await listRecentSessions(db)).toEqual([expect.objectContaining({ sets: 2, exercises: 1 })]);
});

it('workoutActivityByDay counts working sets of finished, live sessions by local start date', async () => {
  expect(await workoutActivityByDay(db, '2026-12-01', '2026-12-31')).toEqual({}); // nothing logged
  // Local noon, so the local date is the same in every time zone the tests run in.
  const session = async (day: number, sets: { warmup?: boolean }[], finish = true) => {
    vi.setSystemTime(new Date(2026, 11, day, 12, clock++ % 60));
    const s = await startSession(db, user);
    const logged = [];
    for (const x of sets) logged.push(await logSet(db, user, { session_id: s.id, exercise_id: bench, kg: 60, reps: 8, is_warmup: x.warmup }));
    if (finish) await finishSession(db, user, s.id);
    return { s, logged };
  };
  await session(9, [{}]); // before the range
  await session(10, [{ warmup: true }, {}, {}, {}]); // 3 working sets
  await session(12, [{}, {}]);
  const second = await session(12, [{}, {}, {}, {}, {}]);
  await deleteSet(db, user, second.logged[0]!.id); // 2 + 4 = 6
  await session(11, [{ warmup: true }]); // warm-ups only: no working sets, no activity
  const discarded = await session(11, [{}]);
  await discardSession(db, user, discarded.s.id);
  await session(13, [{}]); // after the range
  await session(12, [{}], false); // still active

  expect(await workoutActivityByDay(db, '2026-12-10', '2026-12-12')).toEqual({ '2026-12-10': 3, '2026-12-12': 6 });
  expect(await workoutActivityByDay(db, '2026-12-09', '2026-12-13')).toMatchObject({ '2026-12-09': 1, '2026-12-13': 1 });
});

it('exerciseProgressHistory: finished, live sessions of one exercise in the window, oldest first, by local date', async () => {
  expect(await exerciseProgressHistory(db, bench)).toEqual([]);
  const session = async (day: number, sets: [string, number, number, boolean?][], finish = true) => {
    vi.setSystemTime(new Date(2026, 11, day, 12, clock++ % 60)); // local noon: the same date in any time zone
    const s = await startSession(db, user);
    const logged = [];
    for (const [ex, kg, reps, is_warmup] of sets) logged.push(await logSet(db, user, { session_id: s.id, exercise_id: ex, kg, reps, is_warmup }));
    if (finish) await finishSession(db, user, s.id);
    return { s, logged };
  };
  await session(17, [[bench, 102.5, 5]]); // logged first, sorts after the 14th
  await session(10, [[bench, 90, 5]]); // before the window
  const mixed = await session(14, [[bench, 60, 10, true], [squat, 140, 5], [bench, 100, 5], [bench, 100, 4]]);
  await deleteSet(db, user, mixed.logged[3]!.id);
  await session(15, [[squat, 140, 5]]); // no bench
  const discarded = await session(16, [[bench, 200, 1]]);
  await discardSession(db, user, discarded.s.id);
  await session(18, [[bench, 105, 5]], false); // still active

  vi.setSystemTime(new Date(2026, 11, 20, 12));
  const h = await exerciseProgressHistory(db, bench, 7); // 12-13 … 12-20
  expect(h.map((x) => [x.date, x.sets.map((st) => [st.kg, st.reps, st.is_warmup])])).toEqual([
    ['2026-12-14', [[60, 10, true], [100, 5, false]]],
    ['2026-12-17', [[102.5, 5, false]]],
  ]);
  expect((await exerciseProgressHistory(db, bench, 10)).map((x) => x.date)).toEqual(['2026-12-10', '2026-12-14', '2026-12-17']);
});
