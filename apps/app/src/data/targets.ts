import {
  ageFromBirthYear,
  type Bodyweight,
  goalCalorieOffset,
  bodyweightSchema,
  bmr,
  type Macros,
  macrosForKcal,
  movingAverage,
  type Profile,
  profileSchema,
  type Targets,
  targetsForDate,
  targetsSchema,
  tdee,
  type TrendAdjustment,
  weeklyTrendAdjustment,
} from '@kiln/core';
import { and, desc, eq, gte, isNull } from 'drizzle-orm';

import { bodyweight, profile, targets } from '../db/schema';
import { type Db, localDate, newSyncFields, now } from './rows';

// Rows were zod-parsed on the way in (here or by sync); reads only narrow the enum types.
export type ProfileFields = Partial<Pick<Profile, 'sex' | 'birth_year' | 'height_cm' | 'activity_factor' | 'unit_pref' | 'goal' | 'goal_rate_pct'>>;

export async function loadProfile(db: Db): Promise<Profile | undefined> {
  const [r] = await db.select().from(profile).where(isNull(profile.deleted_at)).orderBy(desc(profile.updated_at)).limit(1);
  return r as Profile | undefined;
}

/** Upserts the user's one profile row (Postgres has `unique (user_id)`, so never a second row). */
export async function saveProfile(db: Db, userId: string, fields: ProfileFields): Promise<Profile> {
  const [existing] = await db.select().from(profile).where(eq(profile.user_id, userId)).limit(1);
  const base = existing ?? { ...newSyncFields(userId), sex: null, birth_year: null, height_cm: null, activity_factor: null, unit_pref: 'kg', goal: 'maintain', goal_rate_pct: null };
  const row = profileSchema.parse({ ...base, ...fields, deleted_at: null, updated_at: now() });
  if (existing) await db.update(profile).set(row).where(eq(profile.id, row.id));
  else await db.insert(profile).values(row);
  return row;
}

export async function logBodyweight(db: Db, userId: string, date: string, kg: number): Promise<Bodyweight> {
  const row = bodyweightSchema.parse({ ...newSyncFields(userId), date, kg });
  await db.insert(bodyweight).values(row);
  return row;
}

/** Latest by date, then by write time. */
export async function latestBodyweight(db: Db): Promise<Bodyweight | undefined> {
  const [r] = await db
    .select()
    .from(bodyweight)
    .where(isNull(bodyweight.deleted_at))
    .orderBy(desc(bodyweight.date), desc(bodyweight.updated_at))
    .limit(1);
  return r;
}

/** Non-deleted weigh-ins, oldest first; with `days`, only those dated in the last `days` days (today included). */
export async function listBodyweight(db: Db, days?: number): Promise<Bodyweight[]> {
  const live = isNull(bodyweight.deleted_at);
  return db
    .select()
    .from(bodyweight)
    .where(days === undefined ? live : and(live, gte(bodyweight.date, localDate(days - 1))))
    .orderBy(bodyweight.date, bodyweight.updated_at);
}

/**
 * Mifflin-St Jeor × activity plus the goal's offset, floored and split by core `macrosForKcal`;
 * undefined until the profile has what the formula needs.
 */
export function suggestTargets(p: Profile, kg: number, today: string): Macros | undefined {
  if (p.sex === null || p.birth_year === null || p.height_cm === null || p.activity_factor === null) return undefined;
  const maintenance = tdee(bmr({ sex: p.sex, kg, heightCm: p.height_cm, age: ageFromBirthYear(p.birth_year, today) }), p.activity_factor);
  return macrosForKcal(maintenance + goalCalorieOffset(p.goal, kg, p.goal_rate_pct), kg);
}

export type WeightTrend = {
  latest: Bodyweight;
  /** 7-day average ending on the latest weigh-in: the weight suggestions use. */
  avgKg: number;
  /** The weekly check-in, once two weeks of weigh-ins allow it. */
  adjustment: TrendAdjustment | undefined;
};

/** Undefined with no weigh-ins. `rows` as `listBodyweight` returns them (oldest first). */
export function weightTrend(rows: Bodyweight[], p: Pick<Profile, 'goal' | 'goal_rate_pct'>, today: string): WeightTrend | undefined {
  const latest = rows.at(-1);
  if (!latest) return undefined;
  return {
    latest,
    avgKg: movingAverage(rows).at(-1)!.kg,
    adjustment: weeklyTrendAdjustment({ goal: p.goal, ratePct: p.goal_rate_pct, bodyweightRows: rows, today }),
  };
}

export async function loadTargets(db: Db, date: string): Promise<Targets | undefined> {
  return targetsForDate((await db.select().from(targets).where(isNull(targets.deleted_at))) as Targets[], date);
}

/** New row every time: history is kept and `targetsForDate` picks the one in effect. */
export async function setTargets(db: Db, userId: string, t: Macros & { effective_from: string }): Promise<Targets> {
  const row = targetsSchema.parse({ ...newSyncFields(userId), ...t });
  await db.insert(targets).values(row);
  return row;
}
