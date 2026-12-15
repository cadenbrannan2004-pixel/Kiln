import { describe, expect, it } from 'vitest';

import { monthlyOverloadSuggestion, weeklyRepChange, type ExerciseSessionHistory } from './overload';
import { kgToLb, lbToKg } from './units';

/** [kg, reps, rpe?] working sets; `w` marks a warm-up. */
type S = [number, number, number?] | ['w', number, number];
const session = (date: string, sets: S[]): ExerciseSessionHistory => ({
  date,
  sets: sets.map((s) => (s[0] === 'w' ? { kg: s[1], reps: s[2], is_warmup: true } : { kg: s[0], reps: s[1], rpe: s[2] ?? null })),
});

describe('weeklyRepChange', () => {
  it('is undefined with no working sets', () => {
    expect(weeklyRepChange([], '2026-12-15')).toBeUndefined();
    expect(weeklyRepChange([session('2026-12-10', [['w', 60, 10]])], '2026-12-15')).toBeUndefined();
  });

  it('worked example: latest vs the session a week earlier, set by set, plus four weekly buckets', () => {
    const r = weeklyRepChange(
      [
        session('2026-11-24', [[100, 5], [100, 5], [100, 5]]), // 15
        session('2026-12-01', [[100, 5], [100, 5], [100, 4]]), // 14
        session('2026-12-08', [['w', 60, 10], [100, 6], [100, 5], [100, 5]]), // 16 (warm-up excluded)
        session('2026-12-15', [[100, 6], [100, 6]]), // today, 2 sets so far: 12
        session('2026-12-20', [[100, 20]]), // after today: ignored
      ],
      '2026-12-15',
    );
    // Last week = the newest session in [12-02, 12-08]. Two sets compared: (6 + 6) − (6 + 5) = +1.
    expect(r).toEqual({
      latest: { date: '2026-12-15', reps: 12 },
      previous: { date: '2026-12-08', reps: 16, basis: 'week' },
      delta: 1,
      // Windows ending 11-24, 12-01, 12-08, 12-15 (7 days each).
      weeks: [15, 14, 16, 12],
      fourWeekDelta: -3, // 12 − 15
    });
  });

  it('falls back to the previous session when none falls last week; same-day sessions are not "previous"', () => {
    const r = weeklyRepChange(
      [
        session('2026-12-15', [[50, 5]]), // earlier the same day
        session('2026-12-15', [[100, 8], [100, 8]]),
        session('2026-12-12', [[100, 10], [100, 9], [100, 8]]), // unsorted input is sorted by date
      ],
      '2026-12-15',
    );
    expect(r).toEqual({
      latest: { date: '2026-12-15', reps: 16 },
      previous: { date: '2026-12-12', reps: 27, basis: 'session' },
      delta: -3, // (8 + 8) − (10 + 9)
      weeks: [null, null, null, 27], // the best session in the window
      fourWeekDelta: null,
    });
  });

  it('has no previous with a single session', () => {
    expect(weeklyRepChange([session('2026-12-15', [[100, 5]])], '2026-12-15')).toMatchObject({ previous: null, delta: null });
  });

  it('rejects NaN, Infinity, out-of-range values and bad dates', () => {
    expect(() => weeklyRepChange([session('2026-12-15', [[Number.NaN, 5]])], '2026-12-15')).toThrow();
    expect(() => weeklyRepChange([session('2026-12-15', [[Number.POSITIVE_INFINITY, 5]])], '2026-12-15')).toThrow();
    expect(() => weeklyRepChange([session('2026-12-15', [[2000.01, 5]])], '2026-12-15')).toThrow();
    expect(() => weeklyRepChange([session('2026-12-15', [[100, 1001]])], '2026-12-15')).toThrow();
    expect(() => weeklyRepChange([session('15/12/2026', [[100, 5]])], '2026-12-15')).toThrow();
    expect(() => weeklyRepChange([], 'today')).toThrow();
  });
});

describe('monthlyOverloadSuggestion', () => {
  const today = '2026-12-15';
  const kgBarbell = { today, unit: 'kg' as const, equipment: 'barbell' };

  it('is undefined with no working sets in the last 30 days', () => {
    expect(monthlyOverloadSuggestion([], kgBarbell)).toBeUndefined();
    expect(monthlyOverloadSuggestion([session('2026-12-10', [['w', 60, 10]])], kgBarbell)).toBeUndefined();
    expect(monthlyOverloadSuggestion([session('2026-11-14', [[100, 5]])], kgBarbell)).toBeUndefined(); // 31 days ago
  });

  it('worked example: target hit two sessions running at RPE ≤ 8.5 → +2.5 kg on a barbell', () => {
    const history = [
      session('2026-11-15', [[100, 4]]), // 30 days ago: inside the window, but not one of the last two
      session('2026-12-01', [[100, 5, 8], [100, 5, 8.5], [100, 5]]),
      session('2026-12-08', [['w', 60, 10], [100, 5], [100, 5], [100, 6]]),
    ];
    // RPE logged: 8 and 8.5 → average 8.25 ≤ 8.5.
    expect(monthlyOverloadSuggestion(history, { ...kgBarbell, targetReps: 5 })).toEqual({
      action: 'increase',
      currentKg: 100,
      suggestedKg: 102.5,
      deltaKg: 2.5,
      deltaReps: 0,
      reason: 'hit target 2×',
    });
    // No equipment is the barbell/machine default.
    expect(monthlyOverloadSuggestion(history, { today, unit: 'kg', targetReps: 5 })?.suggestedKg).toBe(102.5);
  });

  it('in lb the step is 5 lb (barbell) or 2.5 lb (dumbbell, cable, kettlebell), stored as kg', () => {
    const at = (kg: number) => [session('2026-12-01', [[kg, 8]]), session('2026-12-08', [[kg, 8]])];
    const bar = monthlyOverloadSuggestion(at(lbToKg(225)), { today, unit: 'lb', targetReps: 8, equipment: 'machine' })!;
    expect(bar.deltaKg).toBeCloseTo(2.26796185, 8);
    expect(kgToLb(bar.suggestedKg)).toBeCloseTo(230, 8);

    const db = monthlyOverloadSuggestion(at(lbToKg(50)), { today, unit: 'lb', targetReps: 8, equipment: 'dumbbell' })!;
    expect(db.deltaKg).toBeCloseTo(1.133980925, 8);
    expect(kgToLb(db.suggestedKg)).toBeCloseTo(52.5, 8);

    for (const equipment of ['dumbbell', 'cable', 'kettlebell']) {
      expect(monthlyOverloadSuggestion(at(30), { today, unit: 'kg', targetReps: 8, equipment })).toMatchObject({ suggestedKg: 31.25, deltaKg: 1.25 });
    }
  });

  it('worked example: +2 reps over the month at the same weight, no target → increase; back-off sets ignored', () => {
    const history = [
      session('2026-11-17', [[80, 8], [80, 8]]),
      session('2026-11-24', [[80, 9], [80, 8]]),
      session('2026-12-08', [[80, 10], [80, 9], [60, 12]]), // 60 kg is more than 5% under 80: a back-off set
    ];
    // Top reps at 80 kg: 8 → 10 = +2, and 10 ≥ last time's 9.
    expect(monthlyOverloadSuggestion(history, kgBarbell)).toEqual({
      action: 'increase',
      currentKg: 80,
      suggestedKg: 82.5,
      deltaKg: 2.5,
      deltaReps: 0,
      reason: '+2 reps this month',
    });
  });

  it('bodyweight at 0 kg suggests +1 rep; weighted bodyweight moves by the barbell step', () => {
    const bw = [session('2026-12-01', [[0, 10]]), session('2026-12-08', [[0, 12]])];
    expect(monthlyOverloadSuggestion(bw, { today, unit: 'kg', equipment: 'bodyweight' })).toEqual({
      action: 'increase',
      currentKg: 0,
      suggestedKg: 0,
      deltaKg: 0,
      deltaReps: 1,
      reason: '+2 reps this month',
    });
    const weighted = [session('2026-12-01', [[10, 8]]), session('2026-12-08', [[10, 8]])];
    expect(monthlyOverloadSuggestion(weighted, { today, unit: 'kg', equipment: 'bodyweight', targetReps: 8 })?.suggestedKg).toBe(12.5);
  });

  it('never suggests past the 2000 kg limit', () => {
    const top = [session('2026-12-01', [[1999, 1]]), session('2026-12-08', [[1999, 1]])];
    expect(monthlyOverloadSuggestion(top, { ...kgBarbell, targetReps: 1 })).toMatchObject({ suggestedKg: 2000, deltaKg: 1 });
  });

  it('holds with a reason', () => {
    const hold = (history: ExerciseSessionHistory[], targetReps?: number) => monthlyOverloadSuggestion(history, { ...kgBarbell, targetReps });
    // One session at this weight (the heavier one earlier is more than 5% away).
    expect(hold([session('2026-11-20', [[120, 5]]), session('2026-12-08', [[100, 5]])], 5)).toEqual({
      action: 'hold',
      currentKg: 100,
      suggestedKg: 100,
      deltaKg: 0,
      deltaReps: 0,
      reason: 'one session at this weight so far',
    });
    // Target hit, but RPE 9 and 8.5 average 8.75.
    expect(hold([session('2026-12-01', [[100, 5, 9]]), session('2026-12-08', [[100, 5, 8.5]])], 5)?.reason).toBe('RPE 8.8 is high');
    // Within 5% counts as the same weight: 97.5 ≥ 95.
    expect(hold([session('2026-12-01', [[97.5, 5]]), session('2026-12-08', [[100, 5]])], 5)?.action).toBe('increase');
    expect(hold([session('2026-12-01', [[100, 8], [100, 7]]), session('2026-12-08', [[100, 6]])], 8)?.reason).toBe('reps dipped last time');
    // +2 over the month but down on last time is still a dip.
    expect(hold([session('2026-11-20', [[100, 5]]), session('2026-12-01', [[100, 8]]), session('2026-12-08', [[100, 7]])])?.reason).toBe(
      'reps dipped last time',
    );
    expect(hold([session('2026-12-01', [[100, 6]]), session('2026-12-08', [[100, 7]])], 8)?.reason).toBe('building toward 8 reps');
    expect(hold([session('2026-12-01', [[100, 6]]), session('2026-12-08', [[100, 7]])])?.reason).toBe('building reps at this weight');
  });

  it('rejects bad options', () => {
    const h = [session('2026-12-08', [[100, 5]])];
    expect(() => monthlyOverloadSuggestion(h, { ...kgBarbell, targetReps: 0 })).toThrow();
    expect(() => monthlyOverloadSuggestion(h, { ...kgBarbell, targetReps: Number.NaN })).toThrow();
    expect(() => monthlyOverloadSuggestion(h, { today, unit: 'st' as 'kg' })).toThrow();
    expect(() => monthlyOverloadSuggestion(h, { ...kgBarbell, today: '2026-13-01' })).toThrow();
  });
});
