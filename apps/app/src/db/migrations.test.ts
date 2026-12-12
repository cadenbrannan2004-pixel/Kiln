/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { expect, it } from 'vitest';

const sql = (f: string) => readFileSync(join(__dirname, '../../drizzle', f), 'utf8');
const U = 'u1';
const V = 'u2';

it('0001_timed_meals turns each (user, date, slot) group into one meal and keeps every log', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(sql('0000_init.sql'));
  const ins = db.prepare('insert into food_log (id, user_id, updated_at, deleted_at, date, slot, food_id, grams) values (?, ?, ?, ?, ?, ?, ?, ?)');
  ins.run('l1', U, '2026-12-10T08:00:00Z', null, '2026-12-10', 'breakfast', 'f', 10);
  ins.run('l2', U, '2026-12-10T09:00:00Z', null, '2026-12-10', 'breakfast', 'f', 20);
  ins.run('l3', U, '2026-12-10T19:00:00Z', null, '2026-12-10', 'dinner', 'f', 30);
  ins.run('l4', U, '2026-12-10T15:00:00Z', '2026-12-10T16:00:00Z', '2026-12-10', 'snack', 'f', 40);
  ins.run('l5', U, '2026-12-11T12:00:00Z', null, '2026-12-11', 'lunch', 'f', 50);
  ins.run('l6', V, '2026-12-10T08:00:00Z', null, '2026-12-10', 'breakfast', 'f', 60);
  db.exec(sql('0001_timed_meals.sql'));

  const meals = db
    .prepare(
      `select m.id, m.user_id, m.date, m.minute_of_day, m.updated_at, m.deleted_at, group_concat(l.id, ',') as logs
       from meal m join (select * from food_log order by id) l on l.meal_id = m.id
       group by m.id order by m.user_id, m.date, m.minute_of_day`,
    )
    .all();
  expect(meals.map(({ id, ...rest }) => rest)).toEqual([
    { user_id: U, date: '2026-12-10', minute_of_day: 480, updated_at: '2026-12-10T09:00:00Z', deleted_at: null, logs: 'l1,l2' },
    { user_id: U, date: '2026-12-10', minute_of_day: 930, updated_at: '2026-12-10T15:00:00Z', deleted_at: '2026-12-10T16:00:00Z', logs: 'l4' },
    { user_id: U, date: '2026-12-10', minute_of_day: 1110, updated_at: '2026-12-10T19:00:00Z', deleted_at: null, logs: 'l3' },
    { user_id: U, date: '2026-12-11', minute_of_day: 750, updated_at: '2026-12-11T12:00:00Z', deleted_at: null, logs: 'l5' },
    { user_id: V, date: '2026-12-10', minute_of_day: 480, updated_at: '2026-12-10T08:00:00Z', deleted_at: null, logs: 'l6' },
  ]);
  for (const { id } of meals) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(new Set(meals.map((m) => m.id)).size).toBe(meals.length);

  const logs = db.prepare('select * from food_log order by id').all();
  expect(logs).toHaveLength(6);
  expect(Object.keys(logs[0]!)).toEqual(['id', 'user_id', 'updated_at', 'deleted_at', 'date', 'meal_id', 'food_id', 'grams']);
  expect(logs.map((l) => [l.id, l.deleted_at, l.grams])).toEqual([
    ['l1', null, 10], ['l2', null, 20], ['l3', null, 30], ['l4', '2026-12-10T16:00:00Z', 40], ['l5', null, 50], ['l6', null, 60],
  ]);
});
