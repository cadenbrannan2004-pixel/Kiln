import { describe, expect, it } from 'vitest';

import type { Bodyweight } from './schemas';
import { movingAverage } from './trend';

const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const TS = '2026-12-07T10:00:00Z';
let n = 0;
const bw = (date: string, kg: number, over: Partial<Bodyweight> = {}): Bodyweight => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, user_id: USER, updated_at: TS, deleted_at: null, date, kg, ...over,
});

describe('movingAverage', () => {
  it('averages consecutive days', () => {
    expect(movingAverage([bw('2026-12-01', 80), bw('2026-12-02', 81), bw('2026-12-03', 82)])).toEqual([
      { date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 80.5 }, { date: '2026-12-03', kg: 81 },
    ]);
  });

  it('includes day 1 on day 7 and excludes it on day 8', () => {
    expect(movingAverage([bw('2026-12-01', 80), bw('2026-12-07', 82)]).at(-1)).toEqual({ date: '2026-12-07', kg: 81 });
    expect(movingAverage([bw('2026-12-01', 80), bw('2026-12-08', 82)]).at(-1)).toEqual({ date: '2026-12-08', kg: 82 });
  });

  it('after a 10-day gap a point averages only itself', () => {
    expect(movingAverage([bw('2026-12-01', 80), bw('2026-12-11', 85)]).at(-1)).toEqual({ date: '2026-12-11', kg: 85 });
  });

  it('averages two entries on one date into one point', () => {
    expect(movingAverage([bw('2026-12-01', 80), bw('2026-12-01', 82)])).toEqual([{ date: '2026-12-01', kg: 81 }]);
  });

  it('ignores soft-deleted rows, sorts output, and handles empty input', () => {
    expect(movingAverage([bw('2026-12-03', 82), bw('2026-12-02', 99, { deleted_at: TS }), bw('2026-12-01', 80)])).toEqual([
      { date: '2026-12-01', kg: 80 }, { date: '2026-12-03', kg: 81 },
    ]);
    expect(movingAverage([])).toEqual([]);
  });

  it('crosses a month and year boundary', () => {
    const pts = movingAverage([bw('2026-12-26', 70), bw('2026-12-27', 80), bw('2026-12-31', 82), bw('2027-01-02', 84)]);
    // 2027-01-02 window: 2026-12-27 .. 2027-01-02
    expect(pts.at(-1)).toEqual({ date: '2027-01-02', kg: 82 });
  });

  it('honours a custom window', () => {
    expect(movingAverage([bw('2026-12-01', 80), bw('2026-12-02', 82)], 1).at(-1)).toEqual({ date: '2026-12-02', kg: 82 });
  });
});
