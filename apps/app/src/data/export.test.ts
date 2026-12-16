import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { bodyweight } from '../db/schema';
import { EXERCISE_SEED } from './exerciseSeed';
import { buildUserExportCsvs, exportCsvFile } from './export';
import { deleteFood, saveFood } from './foods';
import { deleteLog, logFood } from './log';
import { type Db } from './rows';
import { logBodyweight } from './targets';
import { testDb } from './test-db';
import { deleteSet, discardSession, finishSession, logSet, seedExercises, startSession } from './training';

const rn = vi.hoisted(() => ({ Platform: { OS: 'web' }, Share: { share: vi.fn(async () => ({ action: 'sharedAction' })) } }));
vi.mock('react-native', () => rn);
vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const bench = EXERCISE_SEED.find((e) => e.name === 'Barbell Bench Press')!;
const TODAY = '2026-12-16';
let db: Db;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse('2026-12-14T12:00:00Z'));
  db = testDb();
  await seedExercises(db);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  rn.Platform.OS = 'web';
});

it('marks every file empty on an empty db and names it by kind and date', async () => {
  const files = await buildUserExportCsvs(db, TODAY);
  expect(files.nutrition).toEqual({ filename: 'kiln-nutrition-2026-12-16.csv', csv: expect.stringMatching(/^date,meal_number,.*\r\n$/), empty: true });
  expect(files.bodyweight).toEqual({ filename: 'kiln-bodyweight-2026-12-16.csv', csv: 'date,kg,lb\r\n', empty: true });
  expect(files.workouts.empty).toBe(true);
});

it('exports live rows only; a deleted food still names its entry', async () => {
  const f = await saveFood(db, user, { source: 'custom', source_id: null, name: 'Oats', brand: null, serving_g: null, kcal_100g: 389, protein_100g: 16.9, carbs_100g: 66.3, fat_100g: 6.9 });
  await logFood(db, user, { date: '2026-12-14', minute_of_day: 450 }, { food_id: f.id, grams: 100 });
  const gone = await logFood(db, user, { date: '2026-12-14', minute_of_day: 450 }, { food_id: f.id, grams: 50 });
  await deleteLog(db, gone.log.id);
  await deleteFood(db, f.id);

  await logBodyweight(db, user, '2026-12-14', 80);
  const w = await logBodyweight(db, user, '2026-12-15', 99);
  await db.update(bodyweight).set({ deleted_at: '2026-12-15T00:00:00Z' }).where(eq(bodyweight.id, w.id));

  const s = await startSession(db, user);
  await logSet(db, user, { session_id: s.id, exercise_id: bench.id, kg: 100, reps: 5, rpe: 8 });
  const dropped = await logSet(db, user, { session_id: s.id, exercise_id: bench.id, kg: 300, reps: 1 });
  await deleteSet(db, user, dropped.id);
  await finishSession(db, user, s.id, '=1+1');
  const discarded = await startSession(db, user);
  await logSet(db, user, { session_id: discarded.id, exercise_id: bench.id, kg: 200, reps: 5 });
  await discardSession(db, user, discarded.id);

  const files = await buildUserExportCsvs(db, TODAY);
  expect(files.nutrition.csv.split('\r\n').slice(1)).toEqual(['2026-12-14,1,07:30,Oats,,100,389,16.9,66.3,6.9', '']);
  expect(files.bodyweight.csv).toBe('date,kg,lb\r\n2026-12-14,80,176.37\r\n');
  expect(files.workouts.csv.split('\r\n').slice(1)).toEqual([
    `2026-12-14,${s.id},Barbell Bench Press,${bench.primary_muscle},${bench.equipment ?? ''},1,5,100,220.46,8,false,116.67,'=1+1`,
    '',
  ]);
  expect(Object.values(files).map((x) => x.empty)).toEqual([false, false, false]);
});

it('web: downloads a BOM-prefixed CSV blob through an <a download>', async () => {
  const a = { href: '', download: '', click: vi.fn(), remove: vi.fn() };
  const appendChild = vi.fn();
  vi.stubGlobal('document', { createElement: vi.fn(() => a), body: { appendChild } });
  const created = vi.spyOn(URL, 'createObjectURL');

  await exportCsvFile('kiln-bodyweight-2026-12-16.csv', 'date,kg,lb\r\n');

  expect(a.download).toBe('kiln-bodyweight-2026-12-16.csv');
  expect(a.href).toMatch(/^blob:/);
  expect(appendChild).toHaveBeenCalledWith(a);
  expect(a.click).toHaveBeenCalledOnce();
  expect(a.remove).toHaveBeenCalledOnce();
  const blob = created.mock.calls[0]![0] as Blob;
  expect(blob.type).toBe('text/csv;charset=utf-8');
  expect([...new Uint8Array(await blob.arrayBuffer())].slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
  created.mockRestore();
});

it('native: opens the share sheet with the CSV text', async () => {
  rn.Platform.OS = 'ios';
  await exportCsvFile('kiln-workouts-2026-12-16.csv', 'a\r\n');
  expect(rn.Share.share).toHaveBeenCalledWith({ title: 'kiln-workouts-2026-12-16.csv', message: 'a\r\n' });
});
