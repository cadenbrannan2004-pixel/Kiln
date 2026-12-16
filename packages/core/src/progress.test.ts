import { describe, expect, it } from 'vitest';

import { e1rm } from './lifts';
import { bodyweightSeries, type DatedSession, strengthProgress, weeklyAdherence, weeklyVolume } from './progress';
import type { Bodyweight, Exercise, Food, FoodLog, Meal, Targets, WorkoutSession, WorkoutSet } from './schemas';

const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const TS = '2026-12-07T10:00:00Z';
// 2026-12-16 is a Wednesday; its week starts Monday 2026-12-14.
const TODAY = '2026-12-16';

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

describe('bodyweightSeries', () => {
  const bw = (date: string, kg: number, over: Partial<Bodyweight> = {}): Bodyweight => ({
    id: uid(), user_id: USER, updated_at: TS, deleted_at: null, date, kg, ...over,
  });
  const rows = [
    bw('2026-11-10', 80),
    bw('2026-11-16', 81),
    bw('2026-11-17', 82),
    bw('2026-12-01', 99, { deleted_at: TS }),
    bw('2026-12-16', 79),
    bw('2026-12-20', 70), // after today
  ];

  it('30d keeps today and the 29 days before; the first average still sees the day before the cut', () => {
    const s = bodyweightSeries(rows, '30d', TODAY);
    expect(s.points).toEqual([{ date: '2026-11-17', kg: 82 }, { date: '2026-12-16', kg: 79 }]);
    // Nov 17's 7-day window is Nov 11–17: (81 + 82) / 2. Nov 10 is 7 days back, so out.
    expect(s.average).toEqual([{ date: '2026-11-17', kg: 81.5 }, { date: '2026-12-16', kg: 79 }]);
  });

  it('90d, 1y and all reach further back; nothing after today shows', () => {
    expect(bodyweightSeries(rows, '90d', TODAY).points.map((p) => p.date)).toEqual(['2026-11-10', '2026-11-16', '2026-11-17', '2026-12-16']);
    const year = [bw('2025-12-16', 90), bw('2025-12-17', 91)];
    expect(bodyweightSeries(year, '1y', TODAY).points).toEqual([{ date: '2025-12-17', kg: 91 }]);
    expect(bodyweightSeries([...year, ...rows], 'all', TODAY).points).toHaveLength(6);
  });

  it('keeps two weigh-ins on one day, by write time', () => {
    const s = bodyweightSeries([bw(TODAY, 80, { updated_at: '2026-12-16T20:00:00Z' }), bw(TODAY, 79, { updated_at: '2026-12-16T07:00:00Z' })], '30d', TODAY);
    expect(s.points.map((p) => p.kg)).toEqual([79, 80]);
    expect(s.average).toEqual([{ date: TODAY, kg: 79.5 }]);
  });

  it('is empty with no weigh-ins', () => {
    expect(bodyweightSeries([], 'all', TODAY)).toEqual({ points: [], average: [] });
  });
});

describe('weeklyAdherence', () => {
  // 100 kcal, 10 g protein, 10 g carbs, 2 g fat per 100 g: grams = kcal.
  const FOOD = '11111111-1111-4111-8111-111111111111';
  const foods = new Map<string, Food>([[FOOD, {
    id: FOOD, user_id: USER, updated_at: TS, deleted_at: TS, source: 'custom', source_id: null, name: 'Mix', brand: null,
    serving_g: null, kcal_100g: 100, protein_100g: 10, carbs_100g: 10, fat_100g: 2,
  }]]);
  const meals: Meal[] = [];
  const logs: FoodLog[] = [];
  const eat = (date: string, grams: number, over: { meal?: Partial<Meal>; log?: Partial<FoodLog> } = {}) => {
    const m: Meal = { id: uid(), user_id: USER, updated_at: TS, deleted_at: null, date, minute_of_day: 480, ...over.meal };
    meals.push(m);
    logs.push({ id: uid(), user_id: USER, updated_at: TS, deleted_at: null, date, meal_id: m.id, food_id: FOOD, grams, ...over.log });
  };
  const target = (effective_from: string, kcal: number): Targets => ({
    id: uid(), user_id: USER, updated_at: TS, deleted_at: null, effective_from, kcal, protein_g: kcal / 10, carbs_g: kcal / 10, fat_g: kcal / 25,
  });
  const targets = [target('2026-12-01', 2000), target('2026-12-10', 2500)];

  eat('2026-11-30', 1800); // before any target
  eat('2026-12-07', 1000); // two meals, one day: 2000, on target
  eat('2026-12-07', 1000);
  eat('2026-12-09', 2300); // 15% over 2000: off
  eat('2026-12-10', 5000, { log: { deleted_at: TS } }); // deleted entry
  eat('2026-12-11', 2400); // 4% under the new 2500: on
  eat('2026-12-12', 3000, { meal: { deleted_at: TS } }); // entry under a deleted meal
  eat('2026-12-14', 2750); // exactly +10% of 2500: on
  eat('2026-12-17', 9000); // after today
  eat('2026-10-25', 2000); // before the 8 weeks

  const weeks = weeklyAdherence({ meals, logs, foods, targets, today: TODAY });

  it('returns 8 Mon–Sun weeks, oldest first, ending with this one', () => {
    expect(weeks.map((w) => w.weekStart)).toEqual([
      '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14',
    ]);
  });

  it('worked example: three logged days, one over by 15%, a target change mid-week', () => {
    const w = weeks[6]!;
    expect(w.daysLogged).toBe(3);
    // (2000 + 2300 + 2400) / 3 kcal; protein is a tenth, fat a fiftieth.
    expect(w.avg!.kcal).toBeCloseTo(2233.33, 2);
    expect(w.avg!.protein_g).toBeCloseTo(223.33, 2);
    expect(w.avg!.carbs_g).toBeCloseTo(223.33, 2);
    expect(w.avg!.fat_g).toBeCloseTo(44.67, 2);
    // Targets on the logged days: 2000, 2000, 2500.
    expect(w.target!.kcal).toBeCloseTo(2166.67, 2);
    expect(w.target!.fat_g).toBeCloseTo(86.67, 2);
    expect(w).toMatchObject({ daysWithTarget: 3, daysOnTarget: 2 });
    expect(w.adherence).toBeCloseTo(2 / 3);
  });

  it('a day with no target counts as logged but not toward adherence', () => {
    expect(weeks[5]).toMatchObject({ weekStart: '2026-11-30', daysLogged: 1, target: null, daysWithTarget: 0, daysOnTarget: 0, adherence: null });
    expect(weeks[5]!.avg!.kcal).toBe(1800);
  });

  it('+10% is still on target; days after today are ignored', () => {
    expect(weeks[7]).toMatchObject({ daysLogged: 1, daysOnTarget: 1, adherence: 1 });
  });

  it('an empty week has nulls, not zeros', () => {
    expect(weeks[0]).toEqual({ weekStart: '2026-10-26', daysLogged: 0, avg: null, target: null, daysWithTarget: 0, daysOnTarget: 0, adherence: null });
  });

  it('takes a week count', () => {
    expect(weeklyAdherence({ meals, logs, foods, targets, today: TODAY, weeks: 1 }).map((w) => w.weekStart)).toEqual(['2026-12-14']);
  });
});

const BENCH = 'bbbbbbbb-0000-4000-8000-000000000001';
const SQUAT = 'bbbbbbbb-0000-4000-8000-000000000002';
const ROW = 'bbbbbbbb-0000-4000-8000-000000000003';
const CURL = 'bbbbbbbb-0000-4000-8000-000000000004';
const exercise = (id: string, primary_muscle: string): Exercise => ({
  id, user_id: null, updated_at: TS, deleted_at: null, name: id, primary_muscle, equipment: 'barbell',
});
const exercises = new Map([
  [BENCH, exercise(BENCH, 'Chest')],
  [SQUAT, exercise(SQUAT, 'Quads')],
  [ROW, exercise(ROW, 'Back')],
  [CURL, exercise(CURL, 'Biceps')],
]);

type SetSpec = [exercise: string, kg: number, reps: number, over?: Partial<WorkoutSet>];
function session(date: string, specs: SetSpec[], over: Partial<WorkoutSession> = {}): DatedSession {
  const s: WorkoutSession = {
    id: uid(), user_id: USER, updated_at: TS, deleted_at: null, started_at: `${date}T10:00:00Z`, ended_at: `${date}T11:00:00Z`,
    template_id: null, notes: null, ...over,
  };
  const sets = specs.map(([exercise_id, kg, reps, o], position): WorkoutSet => ({
    id: uid(), user_id: USER, updated_at: TS, deleted_at: null, session_id: s.id, exercise_id, position, reps, kg, rpe: null, is_warmup: false, ...o,
  }));
  return { date, session: s, sets };
}
const times = (k: number, spec: SetSpec) => Array.from({ length: k }, () => spec);

describe('weeklyVolume', () => {
  const sessions = [
    session('2026-12-14', [
      [BENCH, 60, 5, { is_warmup: true }],
      ...times(3, [BENCH, 100, 5]),
      [BENCH, 100, 5, { deleted_at: TS }],
      ...times(2, [SQUAT, 140, 3]),
    ]),
    session('2026-12-15', times(5, [BENCH, 100, 5]), { ended_at: null }), // unfinished
    session('2026-12-15', times(5, [BENCH, 100, 5]), { deleted_at: TS }), // discarded
    session('2026-12-08', times(4, [BENCH, 100, 5])),
    session('2026-12-01', times(4, [ROW, 60, 10])),
    session('2026-11-24', times(4, [BENCH, 90, 5])),
    session('2026-11-15', times(4, [BENCH, 90, 5])), // before the 4 earlier weeks (from Nov 16)
  ];

  it('worked example: this week vs the mean of the 4 full weeks before it', () => {
    expect(weeklyVolume(sessions, exercises, TODAY)).toEqual([
      // 3 × 100 × 5 = 1500; earlier (4 + 4) / 4 = 2 sets, (2000 + 1800) / 4 = 950 kg.
      { muscle: 'Chest', thisWeek: { sets: 3, kg: 1500 }, average: { sets: 2, kg: 950 } },
      { muscle: 'Quads', thisWeek: { sets: 2, kg: 840 }, average: { sets: 0, kg: 0 } },
      { muscle: 'Back', thisWeek: { sets: 0, kg: 0 }, average: { sets: 1, kg: 600 } },
    ]);
  });

  it('ties sort by name, and the window takes a week count', () => {
    const tie = [session('2026-12-14', [[ROW, 50, 10], [BENCH, 50, 10]])];
    expect(weeklyVolume(tie, exercises, TODAY).map((v) => v.muscle)).toEqual(['Back', 'Chest']);
    expect(weeklyVolume(sessions, exercises, TODAY, 1)).toEqual([
      { muscle: 'Chest', thisWeek: { sets: 3, kg: 1500 }, average: { sets: 4, kg: 2000 } },
      { muscle: 'Quads', thisWeek: { sets: 2, kg: 840 }, average: { sets: 0, kg: 0 } },
    ]);
  });

  it('throws on a set whose exercise is missing (a sync bug)', () => {
    expect(() => weeklyVolume([session(TODAY, [['cccccccc-0000-4000-8000-000000000009', 50, 5]])], exercises, TODAY)).toThrow(/missing exercise/);
  });
});

describe('strengthProgress', () => {
  const sessions = [
    session('2026-12-14', [[BENCH, 120, 1, { is_warmup: true }], [BENCH, 100, 6]]),
    session('2026-12-01', [[BENCH, 100, 5], [BENCH, 90, 8], [SQUAT, 140, 3], [CURL, 30, 10, { is_warmup: true }]]),
    session('2026-12-08', [[BENCH, 105, 3]]),
    session('2026-12-10', [[BENCH, 200, 5]], { ended_at: null }), // unfinished
    session('2026-12-11', [[BENCH, 200, 5]], { deleted_at: TS }), // discarded
    session('2026-12-12', [[BENCH, 200, 5, { deleted_at: TS }]]), // only a deleted set
  ];
  const lifts = strengthProgress(sessions);

  it('one point per session, oldest first; the first session is the baseline, not a PR', () => {
    expect(lifts.map((l) => l.exercise_id)).toEqual([BENCH, SQUAT]); // most-logged first; warm-up-only curl absent
    const [bench] = lifts;
    expect(bench!.points.map(({ date, kg, pr }) => ({ date, kg, pr }))).toEqual([
      { date: '2026-12-01', kg: 100, pr: false },
      { date: '2026-12-08', kg: 105, pr: true }, // heavier weight
      { date: '2026-12-14', kg: 100, pr: true }, // better e1RM: 100 × (1 + 6/30) = 120
    ]);
    // 100 × 5 → 116.67 beats 90 × 8 → 114; 105 × 3 → 115.5.
    expect(bench!.points.map((p) => p.e1rm)).toEqual([e1rm(100, 5), e1rm(105, 3), e1rm(100, 6)]);
  });

  it('keeps the all-time bests with their dates', () => {
    expect(lifts[0]).toMatchObject({ bestE1rm: { value: 120, date: '2026-12-14' }, heaviest: { kg: 105, date: '2026-12-08' } });
    expect(lifts[1]).toMatchObject({ points: [{ date: '2026-12-01', kg: 140, pr: false }], heaviest: { kg: 140, date: '2026-12-01' } });
  });

  it('a tie keeps the earlier best; equal counts sort by id', () => {
    const tie = strengthProgress([session('2026-12-01', [[SQUAT, 100, 5]]), session('2026-12-02', [[SQUAT, 100, 5], [BENCH, 50, 5]]), session('2026-12-03', [[BENCH, 50, 5]])]);
    expect(tie.map((l) => l.exercise_id)).toEqual([BENCH, SQUAT]);
    expect(tie[1]).toMatchObject({ bestE1rm: { date: '2026-12-01' }, heaviest: { date: '2026-12-01' } });
    expect(tie[1]!.points.map((p) => p.pr)).toEqual([false, false]);
  });

  it('is empty with no sessions', () => {
    expect(strengthProgress([])).toEqual([]);
  });
});
