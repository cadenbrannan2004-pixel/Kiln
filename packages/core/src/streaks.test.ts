import { describe, expect, it } from 'vitest';

import { addDays, buildConsistencyGrid, computeStreak, gridRange } from './streaks';

// Calendar facts used below (hand-checked): 2026-01-01 is a Thursday, so 2026-12-15 is a Tuesday
// (day 349, 348 days later, 348 mod 7 = 5). 2027-02-01 is a Monday and 2027 is not a leap year, so
// February 2027 is exactly Mon 1 – Sun 28. 2028 is a leap year: 2028-02-01 and 2028-02-29 are Tuesdays.

describe('addDays', () => {
  it('crosses month, year and leap-day boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('rejects a malformed date', () => {
    expect(() => addDays('2027-02-29', 1)).toThrow();
  });
});

describe('computeStreak', () => {
  it('counts the run ending today', () => {
    expect(computeStreak(['2026-12-13', '2026-12-14', '2026-12-15'], '2026-12-15')).toEqual({ current: 3, longest: 3, activeToday: true });
  });

  it('keeps a run ending yesterday alive before today is logged', () => {
    expect(computeStreak(['2026-12-12', '2026-12-13', '2026-12-14'], '2026-12-15')).toEqual({ current: 3, longest: 3, activeToday: false });
  });

  it('is 0 once neither today nor yesterday is active', () => {
    expect(computeStreak(['2026-12-12', '2026-12-13'], '2026-12-15')).toEqual({ current: 0, longest: 2, activeToday: false });
    expect(computeStreak([], '2026-12-15')).toEqual({ current: 0, longest: 0, activeToday: false });
  });

  it('a gap ends the run; longest is the best run anywhere', () => {
    // 12-01..12-05 (5), gap on 12-06, 12-07..12-08 (2), gap, 12-14..12-15 (2)
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-14', '2026-12-15'];
    expect(computeStreak(dates, '2026-12-15')).toEqual({ current: 2, longest: 5, activeToday: true });
  });

  it('crosses a year boundary and a leap day', () => {
    expect(computeStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01').current).toBe(3);
    expect(computeStreak(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01').current).toBe(3);
  });

  it('dedupes, ignores unsorted order, malformed and future dates', () => {
    const dates = ['2026-12-15', '2026-12-14', '2026-12-15', '2026-12-14', 'nope', '2026-02-30', '2026-12-16', '2026-12-17', '2026-12-18'];
    expect(computeStreak(dates, '2026-12-15')).toEqual({ current: 2, longest: 2, activeToday: true });
  });

  it('rejects a malformed today', () => {
    expect(() => computeStreak([], '2026-13-01')).toThrow();
  });
});

describe('gridRange', () => {
  it('month: Monday on or before the 1st to Sunday on or after the last day', () => {
    expect(gridRange('2026-12-15', 'month')).toEqual({ from: '2026-11-30', to: '2027-01-03' }); // 5 weeks
    expect(gridRange('2027-02-10', 'month')).toEqual({ from: '2027-02-01', to: '2027-02-28' }); // exactly 4
    expect(gridRange('2028-02-29', 'month')).toEqual({ from: '2028-01-31', to: '2028-03-05' }); // leap Feb, 5
  });

  it('year: the 52 weeks ending on the Sunday of this week', () => {
    expect(gridRange('2026-12-15', 'year')).toEqual({ from: '2025-12-22', to: '2026-12-20' });
    // A Sunday ends its own week; a Monday starts a new one.
    expect(gridRange('2026-12-20', 'year').to).toBe('2026-12-20');
    expect(gridRange('2026-12-21', 'year')).toEqual({ from: '2025-12-29', to: '2026-12-27' });
  });
});

describe('buildConsistencyGrid', () => {
  it('month: Mon–Sun weeks, only this month up to today in range, levels against default thresholds', () => {
    const counts = { '2026-11-30': 3, '2026-12-01': 1, '2026-12-02': 2, '2026-12-03': 3, '2026-12-04': 7, '2026-12-16': 2 };
    const g = buildConsistencyGrid(counts, '2026-12-15', 'month');
    expect(g.weeks).toHaveLength(5);
    expect(g.weeks.every((w) => w.length === 7)).toBe(true);
    expect(g.weeks[0]!.map((c) => c.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(g.weeks[0]!.slice(0, 5)).toEqual([
      { date: '2026-11-30', count: 0, level: 0, inRange: false }, // last month: shown, not counted
      { date: '2026-12-01', count: 1, level: 1, inRange: true },
      { date: '2026-12-02', count: 2, level: 2, inRange: true },
      { date: '2026-12-03', count: 3, level: 3, inRange: true },
      { date: '2026-12-04', count: 7, level: 3, inRange: true },
    ]);
    expect(g.weeks[2]![1]).toEqual({ date: '2026-12-15', count: 0, level: 0, inRange: true });
    expect(g.weeks[2]![2]).toEqual({ date: '2026-12-16', count: 0, level: 0, inRange: false }); // future
    expect(g.weeks[4]![6]!.date).toBe('2027-01-03');
    expect(g.months).toEqual([{ week: 0, label: 'Dec 2026' }]);
    expect(g).toMatchObject({ mode: 'month', days: 15, activeDays: 4, total: 13 });
  });

  it('month: February 2027 is four full weeks; leap February 2028 has 29 days in range', () => {
    expect(buildConsistencyGrid({}, '2027-02-28', 'month')).toMatchObject({ days: 28, activeDays: 0, total: 0 });
    expect(buildConsistencyGrid({}, '2027-02-28', 'month').weeks).toHaveLength(4);
    const leap = buildConsistencyGrid({ '2028-02-29': 1 }, '2028-02-29', 'month');
    expect(leap).toMatchObject({ days: 29, activeDays: 1, months: [{ week: 0, label: 'Feb 2028' }] });
    expect(leap.weeks).toHaveLength(5);
  });

  it('year: 52 aligned weeks, a label on the column holding each 1st, nothing after today', () => {
    const g = buildConsistencyGrid({ '2025-12-22': 1, '2026-06-01': 2, '2026-12-15': 3, '2026-12-16': 9 }, '2026-12-15', 'year');
    expect(g.weeks).toHaveLength(52);
    expect(g.weeks[0]![0]!.date).toBe('2025-12-22');
    expect(g.weeks.at(-1)!.at(-1)!.date).toBe('2026-12-20');
    for (const [i, w] of g.weeks.entries()) expect(w[0]!.date).toBe(addDays('2025-12-22', i * 7));
    // Jan 1 (Thu) sits in week 1 (Dec 29–Jan 4); Feb 1 (Sun) in week 5 (Jan 26–Feb 1); Dec 1 (Tue) in week 49.
    expect(g.months).toHaveLength(12);
    expect(g.months[0]).toEqual({ week: 1, label: 'Jan' });
    expect(g.months[1]).toEqual({ week: 5, label: 'Feb' });
    expect(g.months.at(-1)).toEqual({ week: 49, label: 'Dec' });
    // 364 cells, the 5 after today (Dec 16–20) out of range.
    expect(g).toMatchObject({ mode: 'year', days: 359, activeDays: 3, total: 6 });
  });

  it('year: the first column is labelled when it holds a 1st', () => {
    // 2026-08-24 (Mon) → weeks end Sun 2026-08-30 and start Mon 2025-09-01, the 1st itself.
    expect(buildConsistencyGrid({}, '2026-08-24', 'year').months[0]).toEqual({ week: 0, label: 'Sep' });
  });

  it('custom thresholds (working sets per day) and junk counts', () => {
    const counts = { '2026-12-01': 1, '2026-12-02': 6, '2026-12-03': 11, '2026-12-04': 12, '2026-12-05': -2, '2026-12-06': Number.NaN };
    const g = buildConsistencyGrid(counts, '2026-12-15', 'month', [1, 6, 12]);
    expect(g.weeks[0]!.slice(1).map((c) => [c.count, c.level])).toEqual([[1, 1], [6, 2], [11, 2], [12, 3], [0, 0], [0, 0]]);
    expect(g).toMatchObject({ activeDays: 4, total: 30 });
  });

  it('rejects thresholds that are not ascending positive integers', () => {
    expect(() => buildConsistencyGrid({}, '2026-12-15', 'month', [2, 1, 3])).toThrow();
    expect(() => buildConsistencyGrid({}, '2026-12-15', 'month', [0, 1, 2])).toThrow();
    expect(() => buildConsistencyGrid({}, '2026-12-15', 'month', [1, 1.5, 3])).toThrow();
  });
});
