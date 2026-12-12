/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { expect, it } from 'vitest';

import * as schema from './schema';

const migrationsDir = join(__dirname, '../../../../supabase/migrations');

// Columns per table from every migration, in order: `create table` blocks, then `add column` / `drop column` in `alter table`.
function serverColumns(): Record<string, string[]> {
  const sql = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(join(migrationsDir, f), 'utf8')).join('\n');
  // Fail loudly on changes this parser doesn't model, rather than passing silently.
  expect(sql).not.toMatch(/\brename (column|to)\b/i);
  const tables: Record<string, string[]> = {};
  for (const [, name, body] of sql.matchAll(/^create table (?:if not exists )?(?:public\.)?(\w+) \(\n([\s\S]*?)\n\);/gim)) {
    tables[name!] = body!
      .split('\n')
      .map((line) => line.trim().match(/^(\w+) /)?.[1])
      .filter((col): col is string => !!col && !['unique', 'foreign', 'primary', 'check', 'constraint'].includes(col));
  }
  for (const [, name, body] of sql.matchAll(/alter table (?:public\.)?(\w+)\b([^;]*);/gi)) {
    for (const [, op, col] of body!.matchAll(/\b(add|drop) column (?:if (?:not )?exists )?(\w+)/gi)) {
      tables[name!] = op!.toLowerCase() === 'add' ? [...tables[name!]!, col!] : tables[name!]!.filter((c) => c !== col);
    }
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
  expect(Object.keys(server).length).toBeGreaterThan(0); // the regex matched something
  const sorted = (t: Record<string, string[]>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [...v].sort()]).sort());
  expect(sorted(localColumns)).toEqual(sorted(server));
});
