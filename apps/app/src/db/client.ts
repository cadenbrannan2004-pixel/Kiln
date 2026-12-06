import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseAsync } from 'expo-sqlite';

import * as schema from './schema';

// Async open: on web the sync API throws until the SQLite worker has loaded.
export const dbReady = (async () => {
  const sqlite = await openDatabaseAsync('liftlog.db');
  // ponytail: hand-written DDL for the spike; move to drizzle-kit migrations when the real schema lands.
  await sqlite.execAsync(`CREATE TABLE IF NOT EXISTS bodyweight (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    kg REAL NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  )`);
  return drizzle(sqlite, { schema });
})();
