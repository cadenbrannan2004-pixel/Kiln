/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { expect, it } from 'vitest';

import * as schema from './schema';

const migrationsDir = join(__dirname, '../../../../supabase/migrations');

// ponytail: reads `create table` blocks only; teach it `alter table ... add column` when a migration first uses one.
function serverColumns(): Record<string, string[]> {
  const sql = readdirSync(migrationsDir).sort().map((f) => readFileSync(join(migrationsDir, f), 'utf8')).join('\n');
  const tables: Record<string, string[]> = {};
  for (const [, name, body] of sql.matchAll(/^create table (\w+) \(\n([\s\S]*?)\n\);/gm)) {
    tables[name!] = body!
      .split('\n')
      .map((line) => line.trim().match(/^(\w+) /)?.[1])
      .filter((col): col is string => !!col && !['unique', 'foreign', 'primary', 'check', 'constraint'].includes(col));
  }
  return tables;
}

// Every export of schema.ts is a table.
const localColumns = Object.fromEntries(
  Object.values(schema).map((t) => {
    const { name, columns } = getTableConfig(t);
    return [name, columns.map((c) => c.name)];
  }),
);

it('local tables and columns match the Supabase migrations', () => {
  const server = serverColumns();
  expect(Object.keys(server)).toHaveLength(12);
  const sorted = (t: Record<string, string[]>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [...v].sort()]).sort());
  expect(sorted(localColumns)).toEqual(sorted(server));
});
