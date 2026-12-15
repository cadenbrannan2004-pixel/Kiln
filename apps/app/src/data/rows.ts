import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { randomUUID } from 'expo-crypto';

import type * as schema from '../db/schema';

/** The expo driver (sync) and the tests' sqlite-proxy (async) both fit; every query is awaited. */
export type Db = BaseSQLiteDatabase<'sync' | 'async', unknown, typeof schema>;

/** ISO instant with `Z`, the format every `updated_at`/`deleted_at` uses. */
export const now = () => new Date().toISOString();

/** The local calendar date (YYYY-MM-DD) of an instant. */
export function toLocalDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local calendar date (YYYY-MM-DD) `days` before today. */
export function localDate(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDate(d);
}

// Hermes has no crypto.randomUUID, so ids come from expo-crypto.
export const newSyncFields = (userId: string) => ({ id: randomUUID(), user_id: userId, updated_at: now(), deleted_at: null });
