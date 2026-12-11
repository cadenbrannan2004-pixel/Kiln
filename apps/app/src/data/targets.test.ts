import type { Profile } from '@kiln/core';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it, vi } from 'vitest';

import { bodyweight, profile } from '../db/schema';
import { loadDay } from './log';
import { type Db } from './rows';
import { latestBodyweight, loadProfile, loadTargets, logBodyweight, saveProfile, setTargets, suggestTargets } from './targets';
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
};

it('suggestTargets: worked example from the card; undefined when a field is missing', () => {
  // bmr = 800 + 1125 − 150 + 5 = 1780; × 1.55 = 2759
  expect(suggestTargets(me, 80, '2026-12-11')).toEqual({ kcal: 2759, protein_g: 160, fat_g: 77, carbs_g: 357 });
  expect(suggestTargets({ ...me, height_cm: null }, 80, '2026-12-11')).toBeUndefined();
  expect(suggestTargets({ ...me, sex: null }, 80, '2026-12-11')).toBeUndefined();
  expect(suggestTargets({ ...me, birth_year: null }, 80, '2026-12-11')).toBeUndefined();
  expect(suggestTargets({ ...me, activity_factor: null }, 80, '2026-12-11')).toBeUndefined();
});

it('saveProfile keeps one row per user and merges fields; bad values throw and write nothing', async () => {
  expect(await loadProfile(db)).toBeUndefined();
  const a = await saveProfile(db, user, { sex: 'male', height_cm: 180 });
  expect(a).toMatchObject({ sex: 'male', height_cm: 180, birth_year: null, unit_pref: 'kg', deleted_at: null });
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
