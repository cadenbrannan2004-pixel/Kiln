import { describe, expect, it } from 'vitest';

import type { Targets } from './schemas';
import { ageFromBirthYear, birthYearFromAge, bmr, macroSplit, targetsForDate, tdee } from './targets';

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
