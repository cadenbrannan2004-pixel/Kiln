import { describe, expect, it } from 'vitest';

import type { Bodyweight, Targets } from './schemas';
import {
  ageFromBirthYear,
  birthYearFromAge,
  bmr,
  expectedWeeklyKg,
  goalCalorieOffset,
  macroSplit,
  macrosForKcal,
  targetsForDate,
  tdee,
  weeklyTrendAdjustment,
} from './targets';

describe('bmr (Mifflin-St Jeor)', () => {
  it('male 80 kg, 180 cm, 30 y = 1780', () => {
    expect(bmr({ sex: 'male', kg: 80, heightCm: 180, age: 30 })).toBe(1780);
  });
  it('female 60 kg, 165 cm, 25 y = 1345.25', () => {
    expect(bmr({ sex: 'female', kg: 60, heightCm: 165, age: 25 })).toBe(1345.25);
  });
});

describe('ageFromBirthYear', () => {
  it('is the year difference', () => {
    expect(ageFromBirthYear(1996, '2026-12-07')).toBe(30);
    expect(ageFromBirthYear(1996, '2026-01-01')).toBe(30);
  });
});

describe('birthYearFromAge', () => {
  it('is the inverse of ageFromBirthYear', () => {
    expect(birthYearFromAge(30, '2026-12-14')).toBe(1996);
    expect(ageFromBirthYear(birthYearFromAge(42, '2026-03-01'), '2026-03-01')).toBe(42);
  });
});

describe('tdee', () => {
  it('multiplies bmr by the activity factor', () => {
    expect(tdee(1780, 1.55)).toBe(2759);
  });
});

describe('macroSplit', () => {
  it('protein 2 g/kg, fat 25% of kcal, carbs the rest', () => {
    expect(macroSplit(2759, 80)).toEqual({ protein_g: 160, fat_g: 77, carbs_g: 357 });
  });
  it('never returns negative carbs', () => {
    expect(macroSplit(500, 80)).toEqual({ protein_g: 160, fat_g: 14, carbs_g: 0 });
  });
});

const target = (over: Partial<Targets>): Targets => ({
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  user_id: '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e',
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
  effective_from: '2026-12-01',
  kcal: 2500,
  protein_g: 160,
  carbs_g: 300,
  fat_g: 70,
  ...over,
});

describe('targetsForDate', () => {
  const dec1 = target({ effective_from: '2026-12-01', kcal: 2500 });
  const dec5 = target({ effective_from: '2026-12-05', kcal: 2300 });
  const dec20 = target({ effective_from: '2026-12-20', kcal: 2100 });

  it('picks the newest row in effect, ignoring future rows', () => {
    expect(targetsForDate([dec20, dec1, dec5], '2026-12-07')).toBe(dec5);
  });
  it('includes a row that starts on the date itself', () => {
    expect(targetsForDate([dec1, dec5], '2026-12-05')).toBe(dec5);
  });
  it('ignores soft-deleted rows', () => {
    const deleted = { ...dec5, deleted_at: '2026-12-06T00:00:00Z' };
    expect(targetsForDate([dec1, deleted], '2026-12-07')).toBe(dec1);
  });
  it('returns undefined before the first row', () => {
    expect(targetsForDate([dec1, dec5], '2026-11-30')).toBeUndefined();
    expect(targetsForDate([], '2026-12-07')).toBeUndefined();
  });
  it('breaks an effective_from tie by the later updated_at, compared as instants', () => {
    const older = target({ effective_from: '2026-12-05', updated_at: '2026-12-05T10:00:00+00:00', kcal: 1 });
    const newer = target({ effective_from: '2026-12-05', updated_at: '2026-12-05T09:30:00-01:00', kcal: 2 });
    expect(targetsForDate([newer, older], '2026-12-07')).toBe(newer);
    expect(targetsForDate([older, newer], '2026-12-07')).toBe(newer);
  });
});

describe('goalCalorieOffset', () => {
  it('maintain is 0; cut and bulk move kg × rate% a week at 7,700 kcal/kg', () => {
    expect(goalCalorieOffset('maintain', 80, null)).toBe(0);
    expect(goalCalorieOffset('cut', 80, 0.5)).toBe(-440); // 0.4 kg/wk × 7700 / 7
    expect(goalCalorieOffset('bulk', 80, 0.25)).toBe(220);
    expect(goalCalorieOffset('bulk', 80, 0.75)).toBe(660);
  });
  it('a missing rate uses 0.5%', () => {
    expect(goalCalorieOffset('cut', 80, null)).toBe(-440);
    expect(expectedWeeklyKg('bulk', 80, null)).toBeCloseTo(0.4);
  });
  it('cut and bulk round to the same size', () => {
    expect(goalCalorieOffset('cut', 81.3, 0.25)).toBe(-goalCalorieOffset('bulk', 81.3, 0.25));
  });
});

describe('macrosForKcal', () => {
  it('rounds and splits', () => {
    expect(macrosForKcal(2319.4, 80)).toEqual({ kcal: 2319, ...macroSplit(2319, 80) });
  });
  it('floors at 1,200 kcal and keeps protein at 2 g/kg', () => {
    expect(macrosForKcal(900, 50)).toEqual({ kcal: 1200, protein_g: 100, fat_g: 33, carbs_g: 125 });
  });
});

describe('weeklyTrendAdjustment', () => {
  const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
  let n = 0;
  const bw = (date: string, kg: number, over: Partial<Bodyweight> = {}): Bodyweight => ({
    id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, user_id: USER, updated_at: '2026-12-14T08:00:00Z', deleted_at: null, date, kg, ...over,
  });
  const today = '2026-12-14';
  // Prior window 12-01..12-07, current 12-08..12-14.
  const prev = (kg: number) => ['2026-12-02', '2026-12-04', '2026-12-07'].map((d) => bw(d, kg));
  const cur = (kg: number) => ['2026-12-08', '2026-12-11', '2026-12-14'].map((d) => bw(d, kg));
  const run = (goal: 'cut' | 'maintain' | 'bulk', ratePct: number | null, rows: Bodyweight[]) =>
    weeklyTrendAdjustment({ goal, ratePct, bodyweightRows: rows, today });

  it('a cut losing too slowly gets a nudge down', () => {
    const r = run('cut', 0.5, [...prev(81), ...cur(80.65)])!;
    expect(r.currentAvgKg).toBeCloseTo(80.65);
    expect(r.prevAvgKg).toBeCloseTo(81);
    expect(r.actualWeeklyKg).toBeCloseTo(-0.35);
    expect(r.expectedWeeklyKg).toBeCloseTo(-0.40325);
    expect(r.deltaKcal).toBe(-59); // (−0.40325 + 0.35) × 1100
  });
  it('clamps to ±150 kcal/day', () => {
    expect(run('cut', 0.5, [...prev(81), ...cur(80.8)])!.deltaKcal).toBe(-150);
    expect(run('bulk', 0.5, [...prev(80), ...cur(80)])!.deltaKcal).toBe(150);
    expect(run('bulk', 0.25, [...prev(80), ...cur(80.5)])!.deltaKcal).toBe(-150);
  });
  it('stays at 0 inside the ±30 kcal deadband', () => {
    const r = run('maintain', null, [...prev(80), ...cur(80.02)])!;
    expect(r.expectedWeeklyKg).toBe(0);
    expect(r.deltaKcal).toBe(0);
  });
  it('a missing rate uses 0.5%', () => {
    expect(run('cut', null, [...prev(81), ...cur(80.65)])!.deltaKcal).toBe(-59);
  });
  it('undefined without 3 weigh-in days in each window', () => {
    expect(run('cut', 0.5, cur(80))).toBeUndefined();
    expect(run('cut', 0.5, [...prev(81).slice(1), ...cur(80)])).toBeUndefined();
    expect(run('cut', 0.5, [...prev(81), ...cur(80).slice(1)])).toBeUndefined();
    // Two entries on one day are one weigh-in day.
    expect(run('cut', 0.5, [...prev(81), ...cur(80).slice(1), bw('2026-12-14', 79.9)])).toBeUndefined();
  });
  it('ignores deleted rows and rows outside the two windows', () => {
    const rows = [...prev(81), ...cur(80.65)];
    expect(run('cut', 0.5, [...rows.slice(1), bw('2026-12-03', 81, { deleted_at: '2026-12-04T00:00:00Z' })])).toBeUndefined();
    const r = run('cut', 0.5, [...rows, bw('2026-11-30', 90), bw('2026-12-15', 70)])!;
    expect(r.prevAvgKg).toBeCloseTo(81);
    expect(r.currentAvgKg).toBeCloseTo(80.65);
  });
});
