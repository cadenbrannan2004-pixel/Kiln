import { describe, expect, it } from 'vitest';

import type { Food, FoodLog } from './schemas';
import { dailyTotals, entryMacros, remaining } from './totals';

const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const TS = '2026-12-07T10:00:00Z';
const OATS = '11111111-1111-4111-8111-111111111111';
const EGG = '22222222-2222-4222-8222-222222222222';

const food = (id: string, kcal: number, p: number, c: number, f: number, over: Partial<Food> = {}): Food => ({
  id, user_id: USER, updated_at: TS, deleted_at: null, source: 'custom', source_id: null, name: id, brand: null,
  serving_g: null, kcal_100g: kcal, protein_100g: p, carbs_100g: c, fat_100g: f, ...over,
});
let n = 0;
const log = (food_id: string, grams: number, over: Partial<FoodLog> = {}): FoodLog => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, user_id: USER, updated_at: TS, deleted_at: null,
  date: '2026-12-07', slot: 'breakfast', food_id, grams, ...over,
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

describe('dailyTotals', () => {
  it('sums by slot, with all four slots present and total = their sum', () => {
    const t = dailyTotals([log(OATS, 150), log(EGG, 100, { slot: 'lunch' }), log(EGG, 50, { slot: 'lunch' })], foods, '2026-12-07');
    expect(t.bySlot.breakfast).toEqual({ kcal: 300, protein_g: 15, carbs_g: 30, fat_g: 7.5 });
    expect(t.bySlot.lunch).toEqual({ kcal: 225, protein_g: 18, carbs_g: 1.5, fat_g: 15 });
    expect(t.bySlot.dinner).toEqual(zero);
    expect(t.bySlot.snack).toEqual(zero);
    expect(t.total).toEqual({ kcal: 525, protein_g: 33, carbs_g: 31.5, fat_g: 22.5 });
  });

  it('excludes other dates and soft-deleted logs', () => {
    const t = dailyTotals([log(OATS, 100, { date: '2026-12-06' }), log(OATS, 100, { deleted_at: TS })], foods, '2026-12-07');
    expect(t.total).toEqual(zero);
  });

  it('still counts a soft-deleted food (history stays correct)', () => {
    const gone = new Map([[OATS, { ...oats, deleted_at: TS }]]);
    expect(dailyTotals([log(OATS, 100)], gone, '2026-12-07').total.kcal).toBe(200);
  });

  it('throws on a missing food, naming the id', () => {
    expect(() => dailyTotals([log('33333333-3333-4333-8333-333333333333', 100)], foods, '2026-12-07')).toThrow(
      '33333333-3333-4333-8333-333333333333',
    );
  });

  it('ignores a missing food on a log it would skip anyway', () => {
    expect(dailyTotals([log('33333333-3333-4333-8333-333333333333', 100, { date: '2026-12-06' })], foods, '2026-12-07').total).toEqual(zero);
  });
});

describe('remaining', () => {
  it('is target minus total, negative when over', () => {
    expect(remaining({ kcal: 2600, protein_g: 100, carbs_g: 300, fat_g: 70 }, { kcal: 2500, protein_g: 160, carbs_g: 300, fat_g: 70 })).toEqual({
      kcal: -100, protein_g: 60, carbs_g: 0, fat_g: 0,
    });
  });
});
