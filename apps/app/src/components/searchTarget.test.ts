import { describe, expect, it } from 'vitest';

import { targetFromParams } from './searchTarget';

const id = '3f1c2a7e-8b4d-4c6a-9e2f-1a2b3c4d5e6f';

describe('targetFromParams', () => {
  it('reads an existing meal', () => {
    expect(targetFromParams({ meal: id })).toEqual({ meal_id: id });
    expect(targetFromParams({ meal: [id, 'x'] })).toEqual({ meal_id: id });
  });

  it('reads a new meal from a date and a 24 h time', () => {
    expect(targetFromParams({ date: '2026-12-13', at: '18:30' })).toEqual({ date: '2026-12-13', minute_of_day: 1110 });
    expect(targetFromParams({ date: '2026-12-13', at: '00:00' })).toEqual({ date: '2026-12-13', minute_of_day: 0 });
  });

  it('prefers the meal when both are given', () => {
    expect(targetFromParams({ meal: id, date: '2026-12-13', at: '18:30' })).toEqual({ meal_id: id });
  });

  it('rejects anything else', () => {
    for (const p of [
      {},
      { meal: 'not-a-uuid' },
      { date: '2026-12-13' },
      { at: '18:30' },
      { date: '2026-02-30', at: '18:30' },
      { date: '13/12/2026', at: '18:30' },
      { date: '2026-12-13', at: '24:00' },
      { date: '2026-12-13', at: '6:30 pm' },
    ]) {
      expect(targetFromParams(p)).toBeNull();
    }
  });
});
