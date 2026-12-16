import { describe, expect, it } from 'vitest';

import { buildBodyweightCsv, buildNutritionCsv, buildWorkoutsCsv, toCsv } from './exportCsv';
import type { DatedSession } from './progress';
import type { Bodyweight, Exercise, Food, FoodLog, Meal } from './schemas';

const USER = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9b0a3e';
const TS = '2026-12-07T10:00:00Z';
const lines = (csv: string) => csv.split('\r\n');

describe('toCsv', () => {
  it('writes CRLF records with a trailing CRLF, numbers and booleans as-is, null as empty', () => {
    expect(toCsv(['a', 'b', 'c', 'd'], [[1.5, true, null, undefined], [0, false, 'x', -2]])).toBe('a,b,c,d\r\n1.5,true,,\r\n0,false,x,-2\r\n');
  });

  it('quotes commas, quotes, CR and LF and doubles inner quotes (RFC 4180)', () => {
    expect(toCsv(['v'], [['a,b'], ['say "hi"'], ['two\nlines'], ['cr\rhere'], ['plain']])).toBe(
      'v\r\n"a,b"\r\n"say ""hi"""\r\n"two\nlines"\r\n"cr\rhere"\r\nplain\r\n',
    );
  });

  it.each([
    ['=SUM(A1:A2)', "'=SUM(A1:A2)"],
    ['+1+1', "'+1+1"],
    ['-2+3', "'-2+3"],
    ['@cmd', "'@cmd"],
    ['\tTAB', "'\tTAB"],
  ])('neutralizes a formula trigger: %j → %j', (input, out) => {
    expect(lines(toCsv(['v'], [[input]]))[1]).toBe(out);
  });

  it('neutralizes a leading CR and still quotes it', () => {
    expect(toCsv(['v'], [['\r=1']])).toBe('v\r\n"\'\r=1"\r\n');
  });

  it('neutralizes and quotes together, and only at the start', () => {
    expect(lines(toCsv(['v'], [['=HYPERLINK("x","y")']]))[1]).toBe('"\'=HYPERLINK(""x"",""y"")"');
    expect(lines(toCsv(['v'], [['a=b']]))[1]).toBe('a=b');
  });

  it('a negative number stays a number; a negative numeric string is text and gets the prefix', () => {
    expect(lines(toCsv(['n', 's'], [[-5, '-5']]))[1]).toBe("-5,'-5");
  });

  it('writes a non-finite number as empty and neutralizes the header too', () => {
    expect(toCsv(['=h'], [[Number.NaN], [Number.POSITIVE_INFINITY]])).toBe("'=h\r\n\r\n\r\n");
  });
});

describe('buildNutritionCsv', () => {
  // Oats 389 kcal, 16.9 P, 66.3 C, 6.9 F per 100 g; the egg food is soft-deleted but still counts.
  const OATS = '11111111-1111-4111-8111-111111111111';
  const EGG = '22222222-2222-4222-8222-222222222222';
  const food = (id: string, name: string, brand: string | null, kcal: number, p: number, c: number, f: number, over: Partial<Food> = {}): Food => ({
    id, user_id: USER, updated_at: TS, deleted_at: null, source: 'custom', source_id: null, name, brand, serving_g: null,
    kcal_100g: kcal, protein_100g: p, carbs_100g: c, fat_100g: f, ...over,
  });
  const foods = new Map([[OATS, food(OATS, 'Rolled oats', 'Acme, Inc', 389, 16.9, 66.3, 6.9)], [EGG, food(EGG, '=Egg', null, 143, 12.6, 0.7, 9.5, { deleted_at: TS })]]);
  const meal = (id: string, date: string, minute_of_day: number, over: Partial<Meal> = {}): Meal => ({ id, user_id: USER, updated_at: TS, deleted_at: null, date, minute_of_day, ...over });
  const M1 = 'aaaaaaaa-0000-4000-8000-000000000001';
  const M2 = 'aaaaaaaa-0000-4000-8000-000000000002';
  const M3 = 'aaaaaaaa-0000-4000-8000-000000000003';
  const M4 = 'aaaaaaaa-0000-4000-8000-000000000004';
  const meals = [meal(M1, '2026-12-08', 1110), meal(M2, '2026-12-08', 450), meal(M3, '2026-12-07', 720), meal(M4, '2026-12-07', 900, { deleted_at: TS })];
  let n = 0;
  const log = (meal_id: string, date: string, food_id: string, grams: number, over: Partial<FoodLog> = {}): FoodLog => ({
    id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, user_id: USER, updated_at: TS, deleted_at: null, date, meal_id, food_id, grams, ...over,
  });
  const logs = [
    log(M1, '2026-12-08', EGG, 100),
    log(M2, '2026-12-08', OATS, 40),
    log(M3, '2026-12-07', OATS, 100),
    log(M3, '2026-12-07', EGG, 50, { deleted_at: TS }),
    log(M4, '2026-12-07', OATS, 100),
  ];

  it('one row per live entry, by date then meal time, numbered like Today; values rounded to 2 decimals', () => {
    expect(lines(buildNutritionCsv({ meals, logs, foods }))).toEqual([
      'date,meal_number,meal_time,food_name,brand,grams,kcal,protein_g,carbs_g,fat_g',
      '2026-12-07,1,12:00,Rolled oats,"Acme, Inc",100,389,16.9,66.3,6.9',
      // 40 g oats: 155.6 kcal, 6.76 P, 26.52 C, 2.76 F.
      '2026-12-08,1,07:30,Rolled oats,"Acme, Inc",40,155.6,6.76,26.52,2.76',
      "2026-12-08,2,18:30,'=Egg,,100,143,12.6,0.7,9.5",
      '',
    ]);
  });

  it('is just the header with no entries', () => {
    expect(buildNutritionCsv({ meals: [], logs: [], foods: new Map() })).toBe('date,meal_number,meal_time,food_name,brand,grams,kcal,protein_g,carbs_g,fat_g\r\n');
  });
});

describe('buildBodyweightCsv', () => {
  const bw = (date: string, kg: number, over: Partial<Bodyweight> = {}): Bodyweight => ({
    id: crypto.randomUUID(), user_id: USER, updated_at: TS, deleted_at: null, date, kg, ...over,
  });

  it('live weigh-ins by date, then write time, with the pound value (kg / 0.45359237)', () => {
    const rows = [
      bw('2026-12-08', 80.5, { updated_at: '2026-12-08T20:00:00Z' }),
      bw('2026-12-08', 80, { updated_at: '2026-12-08T07:00:00Z' }),
      bw('2026-12-07', 81),
      bw('2026-12-06', 90, { deleted_at: TS }),
    ];
    expect(lines(buildBodyweightCsv(rows))).toEqual([
      'date,kg,lb',
      '2026-12-07,81,178.57',
      '2026-12-08,80,176.37',
      '2026-12-08,80.5,177.47',
      '',
    ]);
  });
});

describe('buildWorkoutsCsv', () => {
  const BENCH = 'bbbbbbbb-0000-4000-8000-000000000001';
  const exercises = new Map<string, Exercise>([[BENCH, { id: BENCH, user_id: null, updated_at: TS, deleted_at: null, name: 'Bench, flat', primary_muscle: 'Chest', equipment: null }]]);
  const S1 = 'cccccccc-0000-4000-8000-000000000001';
  const S2 = 'cccccccc-0000-4000-8000-000000000002';
  const S3 = 'cccccccc-0000-4000-8000-000000000003';
  const sess = (id: string, date: string, started_at: string, notes: string | null, sets: [number, number, number, boolean, number | null, string | null][], deleted_at: string | null = null): DatedSession => ({
    date,
    session: { id, user_id: USER, updated_at: TS, deleted_at, started_at, ended_at: null, template_id: null, notes },
    sets: sets.map(([position, kg, reps, is_warmup, rpe, setDeleted], i) => ({
      id: `dddddddd-0000-4000-8000-${id.slice(-4)}${String(i).padStart(8, '0')}`, user_id: USER, updated_at: TS, deleted_at: setDeleted,
      session_id: id, exercise_id: BENCH, position, reps, kg, rpe, is_warmup,
    })),
  });

  it('live sets by session start then position, set_order from 1, e1RM per set', () => {
    const csv = buildWorkoutsCsv(
      [
        sess(S2, '2026-12-08', '2026-12-08T09:00:00Z', null, [[0, 100, 5, false, null, null]]),
        sess(S1, '2026-12-07', '2026-12-07T09:00:00Z', '-felt strong\nnew belt', [
          [3, 100, 5, false, 8.5, null],
          [0, 60, 5, true, null, null],
          [1, 999, 1, false, null, TS],
        ]),
        sess(S3, '2026-12-09', '2026-12-09T09:00:00Z', null, [[0, 100, 5, false, null, null]], TS),
      ],
      exercises,
    );
    expect(lines(csv)).toEqual([
      'date,session_id,exercise,primary_muscle,equipment,set_order,reps,kg,lb,rpe,is_warmup,e1rm_kg,notes',
      // The note's LF stays inside its quoted field; records end in CRLF.
      `2026-12-07,${S1},"Bench, flat",Chest,,1,5,60,132.28,,true,70,"'-felt strong\nnew belt"`,
      `2026-12-07,${S1},"Bench, flat",Chest,,2,5,100,220.46,8.5,false,116.67,"'-felt strong\nnew belt"`,
      `2026-12-08,${S2},"Bench, flat",Chest,,1,5,100,220.46,,false,116.67,`,
      '',
    ]);
  });

  it('throws on a set whose exercise is missing', () => {
    expect(() => buildWorkoutsCsv([sess(S1, '2026-12-07', '2026-12-07T09:00:00Z', null, [[0, 1, 1, false, null, null]])], new Map())).toThrow(/missing exercise/);
  });
});
