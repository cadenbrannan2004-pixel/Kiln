/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { drizzle } from 'drizzle-orm/sqlite-proxy';

import * as schema from '../db/schema';
import type { Db } from './rows';

const migrations = join(__dirname, '../../drizzle');

/** Fresh in-memory db with the app's real generated migrations applied. */
export function testDb(): Db {
  const sqlite = new DatabaseSync(':memory:');
  for (const f of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) sqlite.exec(readFileSync(join(migrations, f), 'utf8'));
  return drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      stmt.setReturnArrays(true); // drizzle maps columns by position; joins repeat names like `id`
      const args = params as SQLInputValue[];
      if (method === 'run') {
        stmt.run(...args);
        return { rows: [] };
      }
      if (method === 'get') return { rows: stmt.get(...args) as unknown as unknown[] };
      return { rows: stmt.all(...args) as unknown as unknown[][] };
    },
    { schema },
  );
}
