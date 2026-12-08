import { describe, expect, it } from 'vitest';

import { bestE1rmByExercise, detectPRs, e1rm } from './lifts';
import type { WorkoutSet } from './schemas';

const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const TS = '2026-12-07T10:00:00Z';
const SESSION = '44444444-4444-4444-8444-444444444444';
const BENCH = '11111111-1111-4111-8111-111111111111';
const SQUAT = '22222222-2222-4222-8222-222222222222';

let n = 0;
const set = (exercise_id: string, kg: number, reps: number, over: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, user_id: USER, updated_at: TS, deleted_at: null,
  session_id: SESSION, exercise_id, position: n, reps, kg, rpe: null, is_warmup: false, ...over,
});

const history = [set(BENCH, 100, 5), set(BENCH, 90, 8)];

describe('e1rm', () => {
  it('uses Epley, with 1 rep = the weight and 0 reps = 0', () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.67, 2);
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 0)).toBe(0);
  });
});

describe('detectPRs', () => {
  it('105x3 over a 100x5 best is a weight PR but not an e1RM PR', () => {
    const s = set(BENCH, 105, 3);
    expect(detectPRs(history, [s])).toEqual([{ set_id: s.id, exercise_id: BENCH, kind: 'weight', value: 105, previous: 100 }]);
  });

  it('100x6 over a 100x5 best is an e1RM PR only', () => {
    const s = set(BENCH, 100, 6);
    const prs = detectPRs(history, [s]);
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({ set_id: s.id, kind: 'e1rm', previous: e1rm(100, 5) });
    expect(prs[0]!.value).toBeCloseTo(120);
  });

  it.each([
    ['a tie', set(BENCH, 100, 5)],
    ['a warm-up', set(BENCH, 120, 5, { is_warmup: true })],
    ['a soft-deleted set', set(BENCH, 120, 5, { deleted_at: TS })],
    ['a 0-rep (failed) set', set(BENCH, 105, 0)],
    ['an exercise with no history', set(SQUAT, 140, 5)],
  ])('%s gives no PR', (_, s) => {
    expect(detectPRs(history, [s])).toEqual([]);
  });

  it('ignores warm-up, deleted and 0-rep sets in history too', () => {
    const h = [set(BENCH, 100, 5), set(BENCH, 200, 5, { is_warmup: true }), set(BENCH, 200, 5, { deleted_at: TS }), set(BENCH, 200, 0)];
    expect(detectPRs(h, [set(BENCH, 105, 3)]).map((p) => p.kind)).toEqual(['weight']);
  });

  it('two beating sets give one PR per kind, each from the best set', () => {
    const heavy = set(BENCH, 110, 2);
    const volume = set(BENCH, 102, 8);
    const prs = detectPRs(history, [set(BENCH, 105, 4), heavy, volume]);
    expect(prs.map((p) => [p.kind, p.set_id])).toEqual([['weight', heavy.id], ['e1rm', volume.id]]);
  });

  it('reports PRs per exercise', () => {
    const h = [...history, set(SQUAT, 140, 5)];
    const prs = detectPRs(h, [set(BENCH, 105, 3), set(SQUAT, 150, 5)]);
    expect(prs.map((p) => [p.exercise_id, p.kind])).toEqual([[BENCH, 'weight'], [SQUAT, 'weight'], [SQUAT, 'e1rm']]);
  });
});

describe('bestE1rmByExercise', () => {
  it('returns the max e1RM per exercise and skips warm-up, deleted and 0-rep sets', () => {
    const OHP = '33333333-3333-4333-8333-333333333333';
    const m = bestE1rmByExercise([
      ...history,
      set(BENCH, 150, 5, { is_warmup: true }),
      set(SQUAT, 140, 1),
      set(SQUAT, 200, 5, { deleted_at: TS }),
      set(OHP, 60, 0),
      set(OHP, 70, 5, { is_warmup: true }),
    ]);
    expect([...m.keys()]).toEqual([BENCH, SQUAT]);
    expect(m.get(BENCH)).toBeCloseTo(116.67, 2);
    expect(m.get(SQUAT)).toBe(140);
  });
});
