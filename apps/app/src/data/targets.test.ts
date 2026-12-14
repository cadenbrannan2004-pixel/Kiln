import type { Profile } from '@kiln/core';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it, vi } from 'vitest';

import { bodyweight, profile } from '../db/schema';
import { loadDay } from './log';
import { type Db } from './rows';
import { localDate } from './rows';
import {
  latestBodyweight,
  listBodyweight,
  loadProfile,
  loadTargets,
  logBodyweight,
  saveProfile,
  setTargets,
  suggestTargets,
  weightTrend,
} from './targets';
import { testDb } from './test-db';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const tick = () => new Promise((r) => setTimeout(r, 2));
let db: Db;
beforeEach(() => {
  db = testDb();
});

const me: Profile = {
  id: crypto.randomUUID(),
  user_id: user,
  updated_at: '2026-12-11T00:00:00Z',
  deleted_at: null,
  sex: 'male',
  birth_year: 1996,
  height_cm: 180,
  activity_factor: 1.55,
  unit_pref: 'kg',
  goal: 'maintain',
  goal_rate_pct: null,
};

it('suggestTargets: worked example from the card; undefined when a field is missing', () => {
  // bmr = 800 + 1125 − 150 + 5 = 1780; × 1.55 = 2759
  expect(suggestTargets(me, 80, '2026-12-11')).toEqual({ kcal: 2759, protein_g: 160, fat_g: 77, carbs_g: 357 });
  expect(suggestTargets({ ...me, height_cm: null }, 80, '2026-12-11')).toBeUndefined();
  expect(suggestTargets({ ...me, sex: null }, 80, '2026-12-11')).toBeUndefined();
  expect(suggestTargets({ ...me, birth_year: null }, 80, '2026-12-11')).toBeUndefined();
  expect(suggestTargets({ ...me, activity_factor: null }, 80, '2026-12-11')).toBeUndefined();
});

it('suggestTargets applies the goal offset and the 1,200 kcal floor', () => {
  // 2759 − 440 (0.4 kg/wk) = 2319; macros re-split at the new kcal, protein stays 2 g/kg
  expect(suggestTargets({ ...me, goal: 'cut', goal_rate_pct: 0.5 }, 80, '2026-12-11')).toEqual({ kcal: 2319, protein_g: 160, fat_g: 64, carbs_g: 275 });
  expect(suggestTargets({ ...me, goal: 'bulk', goal_rate_pct: 0.25 }, 80, '2026-12-11')?.kcal).toBe(2979);
  expect(suggestTargets({ ...me, height_cm: 100, activity_factor: 1, goal: 'cut', goal_rate_pct: 1.5 }, 40, '2026-12-11')?.kcal).toBe(1200);
});

it('saveProfile keeps one row per user and merges fields; bad values throw and write nothing', async () => {
  expect(await loadProfile(db)).toBeUndefined();
  const a = await saveProfile(db, user, { sex: 'male', height_cm: 180 });
  expect(a).toMatchObject({ sex: 'male', height_cm: 180, birth_year: null, unit_pref: 'kg', goal: 'maintain', goal_rate_pct: null, deleted_at: null });
  await tick();
  const b = await saveProfile(db, user, { unit_pref: 'lb' });
  expect(b).toMatchObject({ id: a.id, sex: 'male', height_cm: 180, unit_pref: 'lb' });
  expect(b.updated_at > a.updated_at).toBe(true);
  await expect(saveProfile(db, user, { height_cm: 400 })).rejects.toThrow();
  expect(await db.select().from(profile)).toEqual([b]);
  expect(await loadProfile(db)).toEqual(b);
});

it('saveProfile revives a soft-deleted profile instead of adding a second row', async () => {
  const a = await saveProfile(db, user, { sex: 'female' });
  await db.update(profile).set({ deleted_at: a.updated_at });
  expect(await loadProfile(db)).toBeUndefined();
  const b = await saveProfile(db, user, { birth_year: 1990 });
  expect(b).toMatchObject({ id: a.id, sex: 'female', birth_year: 1990, deleted_at: null });
  expect(await db.select().from(profile)).toHaveLength(1);
});

it('latestBodyweight is the latest date, then the latest write; bad weights throw', async () => {
  expect(await latestBodyweight(db)).toBeUndefined();
  await logBodyweight(db, user, '2026-12-10', 81);
  await logBodyweight(db, user, '2026-12-11', 80.4);
  await tick();
  const c = await logBodyweight(db, user, '2026-12-11', 80.2);
  await logBodyweight(db, user, '2026-12-09', 82);
  expect(await latestBodyweight(db)).toEqual(c);
  await db.update(bodyweight).set({ deleted_at: c.updated_at }).where(eq(bodyweight.id, c.id));
  expect((await latestBodyweight(db))?.kg).toBe(80.4);
  await expect(logBodyweight(db, user, '2026-12-11', 0)).rejects.toThrow();
});

it('setTargets keeps history; loadTargets and loadDay use the row in effect', async () => {
  const t = { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 70 };
  await setTargets(db, user, { effective_from: '2026-12-01', ...t });
  await setTargets(db, user, { effective_from: '2026-12-10', ...t, kcal: 2500 });
  expect(await loadTargets(db, '2026-11-30')).toBeUndefined();
  expect((await loadTargets(db, '2026-12-05'))?.kcal).toBe(2000);
  expect((await loadTargets(db, '2026-12-11'))?.kcal).toBe(2500);
  expect((await loadDay(db, '2026-12-05')).remaining?.kcal).toBe(2000);
  expect((await loadDay(db, '2026-12-11')).remaining?.kcal).toBe(2500);
  await expect(setTargets(db, user, { effective_from: '2026-12-12', ...t, kcal: 20001 })).rejects.toThrow();
  expect(await loadTargets(db, '2026-12-31')).toMatchObject({ kcal: 2500 });
});

it('saveProfile stores the goal and pace; a pace on maintain is refused', async () => {
  const a = await saveProfile(db, user, { goal: 'cut', goal_rate_pct: 0.75 });
  expect(a).toMatchObject({ goal: 'cut', goal_rate_pct: 0.75 });
  expect(await loadProfile(db)).toMatchObject({ goal: 'cut', goal_rate_pct: 0.75 });
  await expect(saveProfile(db, user, { goal: 'maintain' })).rejects.toThrow();
  expect(await saveProfile(db, user, { goal: 'maintain', goal_rate_pct: null })).toMatchObject({ goal: 'maintain', goal_rate_pct: null });
});

it('listBodyweight is oldest first, skips deleted rows, and limits to the last N days', async () => {
  await logBodyweight(db, user, localDate(20), 82);
  const b = await logBodyweight(db, user, localDate(13), 81);
  await logBodyweight(db, user, localDate(14), 81.5);
  const c = await logBodyweight(db, user, localDate(0), 80);
  const d = await logBodyweight(db, user, localDate(3), 80.5);
  await db.update(bodyweight).set({ deleted_at: d.updated_at }).where(eq(bodyweight.id, d.id));
  expect((await listBodyweight(db)).map((r) => r.kg)).toEqual([82, 81.5, 81, 80]);
  expect(await listBodyweight(db, 14)).toEqual([b, c]);
});

it('weightTrend: latest, 7-day average, and the check-in once both weeks have 3 weigh-in days', () => {
  const today = '2026-12-14';
  const row = (date: string, kg: number) => ({ id: crypto.randomUUID(), user_id: user, updated_at: '2026-12-14T00:00:00Z', deleted_at: null, date, kg });
  expect(weightTrend([], me, today)).toBeUndefined();
  const week = [row('2026-12-12', 81), row('2026-12-14', 80)];
  expect(weightTrend(week, me, today)).toEqual({ latest: week[1], avgKg: 80.5, adjustment: undefined });
  const rows = [row('2026-12-02', 81), row('2026-12-04', 81), row('2026-12-07', 81), row('2026-12-08', 80.65), row('2026-12-11', 80.65), row('2026-12-14', 80.65)];
  expect(weightTrend(rows, { goal: 'cut', goal_rate_pct: 0.5 }, today)?.adjustment?.deltaKcal).toBe(-59);
});
