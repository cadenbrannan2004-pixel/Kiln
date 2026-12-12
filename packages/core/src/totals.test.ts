import { describe, expect, it } from 'vitest';

import type { Food, FoodLog, Meal } from './schemas';
import { entryMacros, formatClock, minuteOfDay, parseClock, remaining, summarizeDay } from './totals';

const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const TS = '2026-12-07T10:00:00Z';
const OATS = '11111111-1111-4111-8111-111111111111';
const EGG = '22222222-2222-4222-8222-222222222222';
const M1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const M2 = 'aaaaaaaa-0000-4000-8000-000000000002';
const M3 = 'aaaaaaaa-0000-4000-8000-000000000003';

const food = (id: string, kcal: number, p: number, c: number, f: number, over: Partial<Food> = {}): Food => ({
  id, user_id: USER, updated_at: TS, deleted_at: null, source: 'custom', source_id: null, name: id, brand: null,
  serving_g: null, kcal_100g: kcal, protein_100g: p, carbs_100g: c, fat_100g: f, ...over,
});
let n = 0;
const log = (food_id: string, grams: number, over: Partial<FoodLog> = {}): FoodLog => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, user_id: USER, updated_at: TS, deleted_at: null,
  date: '2026-12-07', meal_id: M1, food_id, grams, ...over,
});
const meal = (id: string, minute_of_day: number, over: Partial<Meal> = {}): Meal => ({
  id, user_id: USER, updated_at: TS, deleted_at: null, date: '2026-12-07', minute_of_day, ...over,
});

const oats = food(OATS, 200, 10, 20, 5);
const egg = food(EGG, 150, 12, 1, 10);
const foods = new Map([[OATS, oats], [EGG, egg]]);
const zero = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };

describe('entryMacros', () => {
  it('scales per-100 g values by grams', () => {
    expect(entryMacros(oats, 150)).toEqual({ kcal: 300, protein_g: 15, carbs_g: 30, fat_g: 7.5 });
  });
});

describe('summarizeDay', () => {
  const day = '2026-12-07';
  const m1 = meal(M1, 480);
  const m2 = meal(M2, 750);

  it('orders meals by start time, numbers them, and sums subtotals and the day total', () => {
    const t = summarizeDay([m2, m1], [log(EGG, 100, { meal_id: M2 }), log(OATS, 150), log(EGG, 50, { meal_id: M2 })], foods, day);
    expect(t.meals.map((m) => [m.meal.id, m.number, m.entries.length])).toEqual([[M1, 1, 1], [M2, 2, 2]]);
    expect(t.meals[0]!.subtotal).toEqual({ kcal: 300, protein_g: 15, carbs_g: 30, fat_g: 7.5 });
    expect(t.meals[1]!.subtotal).toEqual({ kcal: 225, protein_g: 18, carbs_g: 1.5, fat_g: 15 });
    expect(t.meals[1]!.entries[0]!.macros).toEqual({ kcal: 150, protein_g: 12, carbs_g: 1, fat_g: 10 });
    expect(t.total).toEqual({ kcal: 525, protein_g: 33, carbs_g: 31.5, fat_g: 22.5 });
  });

  it('breaks a start-time tie by id, and lists entries oldest first (ties by id)', () => {
    const later = log(OATS, 10, { meal_id: M2, updated_at: '2026-12-07T11:00:00Z' });
    const early = log(OATS, 20, { meal_id: M2, updated_at: '2026-12-07T09:00:00Z' });
    const sameA = log(EGG, 30, { id: '00000000-0000-4000-8000-00000000000a', meal_id: M1 });
    const sameB = log(EGG, 40, { id: '00000000-0000-4000-8000-00000000000b', meal_id: M1 });
    const t = summarizeDay([meal(M2, 600), meal(M1, 600)], [later, sameB, early, sameA], foods, day);
    expect(t.meals.map((m) => m.meal.id)).toEqual([M1, M2]);
    expect(t.meals[0]!.entries.map((e) => e.log.grams)).toEqual([30, 40]);
    expect(t.meals[1]!.entries.map((e) => e.log.grams)).toEqual([20, 10]);
  });

  it('leaves out empty meals, other dates, deleted logs and logs under a deleted meal', () => {
    const t = summarizeDay(
      [m1, m2, meal(M3, 900, { deleted_at: TS })],
      [log(OATS, 100, { date: '2026-12-06' }), log(OATS, 100, { deleted_at: TS }), log(OATS, 100, { meal_id: M3 }), log(EGG, 100, { meal_id: M2 })],
      foods,
      day,
    );
    expect(t.meals.map((m) => [m.meal.id, m.number])).toEqual([[M2, 1]]);
    expect(t.total.kcal).toBe(150);
  });

  it('is empty for a day with nothing logged', () => {
    expect(summarizeDay([m1], [], foods, day)).toEqual({ total: zero, meals: [] });
  });

  it('still counts a soft-deleted food (history stays correct)', () => {
    const gone = new Map([[OATS, { ...oats, deleted_at: TS }]]);
    expect(summarizeDay([m1], [log(OATS, 100)], gone, day).total.kcal).toBe(200);
  });

  it('throws on a missing food or meal, naming the id', () => {
    const missing = '33333333-3333-4333-8333-333333333333';
    expect(() => summarizeDay([m1], [log(missing, 100)], foods, day)).toThrow(`missing food ${missing}`);
    expect(() => summarizeDay([m1], [log(OATS, 100, { meal_id: missing })], foods, day)).toThrow(`missing meal ${missing}`);
  });

  it('ignores a missing food or meal on a log it would skip anyway', () => {
    const missing = '33333333-3333-4333-8333-333333333333';
    const t = summarizeDay([], [log(missing, 100, { meal_id: missing, date: '2026-12-06' }), log(missing, 100, { meal_id: missing, deleted_at: TS })], foods, day);
    expect(t.total).toEqual(zero);
  });
});

describe('clock helpers', () => {
  it('minuteOfDay reads local wall-clock time', () => {
    expect(minuteOfDay(new Date(2026, 11, 7, 0, 0))).toBe(0);
    expect(minuteOfDay(new Date(2026, 11, 7, 18, 30))).toBe(1110);
    expect(minuteOfDay(new Date(2026, 11, 7, 23, 59, 59))).toBe(1439);
  });

  it('parseClock and formatClock round-trip 24 h times', () => {
    for (const [s, m] of [['00:00', 0], ['08:05', 485], ['12:30', 750], ['23:59', 1439]] as const) {
      expect(parseClock(s)).toBe(m);
      expect(formatClock(m)).toBe(s);
    }
  });

  it('parseClock rejects anything but HH:MM', () => {
    for (const bad of ['24:00', '8:00', '08:60', '08:00:00', ' 08:00', '', 'noon']) expect(() => parseClock(bad)).toThrow('HH:MM');
  });

  it('formatClock rejects a value outside a day', () => {
    for (const bad of [-1, 1440, 8.5, Number.NaN]) expect(() => formatClock(bad)).toThrow('minute of day');
  });
});

describe('remaining', () => {
  it('is target minus total, negative when over', () => {
    expect(remaining({ kcal: 2600, protein_g: 100, carbs_g: 300, fat_g: 70 }, { kcal: 2500, protein_g: 160, carbs_g: 300, fat_g: 70 })).toEqual({
      kcal: -100, protein_g: 60, carbs_g: 0, fat_g: 0,
    });
  });
});
