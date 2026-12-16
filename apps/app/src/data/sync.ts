import {
  bodyweightSchema,
  exerciseSchema,
  foodLogSchema,
  foodSchema,
  mealSchema,
  mealTemplateItemSchema,
  mealTemplateSchema,
  mergeRows,
  profileSchema,
  type SyncRow,
  targetsSchema,
  workoutSessionSchema,
  workoutSetSchema,
  workoutTemplateItemSchema,
  workoutTemplateSchema,
} from '@kiln/core';
import { and, eq, gte, inArray, isNotNull, ne } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as s from '../db/schema';
import { seedCommonFoods } from './foods';
import type { Db } from './rows';
import { seedExercises } from './training';

// Last-write-wins sync (docs/PDR.md §3.4, card 044). Local SQLite stays the UI's source of truth.
// Each run: pull rows the server stamped after the cursor (`synced_at`, server clock), merge them with core `mergeRows`,
// then push local rows written since the last push (`updated_at`, this device's clock). Pull first, so a row that lost
// to a newer remote edit is already overwritten locally and never pushed over it.

type Row = SyncRow & { user_id: string | null } & Record<string, unknown>;
type Table = SQLiteTable & { id: SQLiteColumn; user_id: SQLiteColumn; updated_at: SQLiteColumn };

/** FK-safe order: parents before children, for both push (server FKs) and pull. */
export const SYNC_TABLES = [
  ['profile', s.profile, profileSchema],
  ['targets', s.targets, targetsSchema],
  ['food', s.food, foodSchema],
  ['meal_template', s.meal_template, mealTemplateSchema],
  ['meal_template_item', s.meal_template_item, mealTemplateItemSchema],
  ['meal', s.meal, mealSchema],
  ['food_log', s.food_log, foodLogSchema],
  ['bodyweight', s.bodyweight, bodyweightSchema],
  ['exercise', s.exercise, exerciseSchema],
  ['workout_template', s.workout_template, workoutTemplateSchema],
  ['workout_template_item', s.workout_template_item, workoutTemplateItemSchema],
  ['workout_session', s.workout_session, workoutSessionSchema],
  ['workout_set', s.workout_set, workoutSetSchema],
] as const satisfies readonly (readonly [string, Table, { parse: (x: unknown) => unknown }])[];

export type TableName = (typeof SYNC_TABLES)[number][0];

/** The server side. `pull` returns every row stamped after `since` (all of them when null), each with its `synced_at`. */
export type Remote = {
  pull: (table: TableName, since: string | null) => Promise<Record<string, unknown>[]>;
  push: (table: TableName, rows: Record<string, unknown>[]) => Promise<void>;
};

/** Thrown by a Remote when the network is unreachable, so the UI can say offline instead of failed. */
export class SyncOffline extends Error {}

export type KeyValue = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

export const CURSOR_KEY = 'kiln.sync';
type Cursor = { userId: string; push: string | null; pull: Partial<Record<TableName, string>> };

function readCursor(store: KeyValue, userId: string): Cursor {
  try {
    const c = JSON.parse(store.getItem(CURSOR_KEY) ?? 'null') as Cursor | null;
    if (c?.userId === userId) return c;
  } catch {
    // unreadable cursor: a full resync is safe (identical rows are skipped)
  }
  return { userId, push: null, pull: {} };
}

// ponytail: a request that started before the cursor's row but committed after it is still caught if it lands within
// this window; identical re-pulled rows are skipped by mergeRows. Widen it if pushes ever run long transactions.
const PULL_OVERLAP_MS = 30_000;
const TIMESTAMPS = ['updated_at', 'deleted_at', 'started_at', 'ended_at'];
const CHUNK = 500;

const chunks = <T>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));
const instant = (x: string) => Date.parse(x);

/** Postgres sends `+00:00` and microseconds; local rows use `Z` with milliseconds, which local SQL compares as text. */
function normalize(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  for (const k of TIMESTAMPS) if (typeof out[k] === 'string') out[k] = new Date(out[k]).toISOString();
  return out;
}

export async function syncOnce(opts: { db: Db; userId: string; remote: Remote; store: KeyValue; now?: () => string }): Promise<{ pulled: number; pushed: number }> {
  const { db, userId, remote, store } = opts;
  const startedAt = (opts.now ?? (() => new Date().toISOString()))();
  const cursor = readCursor(store, userId);
  const written = new Set<string>(); // pulled into local this run: already on the server
  const winners = new Map<TableName, Row[]>(); // local rows that beat a remote one: the server must get them back
  let pulled = 0;
  let pushed = 0;

  for (const [name, table, schema] of SYNC_TABLES) {
    const since = cursor.pull[name];
    const raw = await remote.pull(name, since ? new Date(instant(since) - PULL_OVERLAP_MS).toISOString() : null);
    if (raw.length === 0) continue;
    const rows = raw.map((r) => schema.parse(normalize(r)) as Row);
    if (name === 'profile') await rekeyProfile(db, rows);
    const local: Row[] = [];
    for (const ids of chunks(rows.map((r) => r.id))) local.push(...((await db.select().from(table).where(inArray(table.id, ids))) as Row[]));
    const { writeLocal, push } = mergeRows(local, rows);
    winners.set(name, push.filter((r) => r.user_id === userId)); // never a shared seed row
    // ponytail: one upsert per row; batch it if a first sync of years of data is ever slow.
    for (const r of writeLocal) {
      await db.insert(table).values(r).onConflictDoUpdate({ target: table.id, set: r });
      written.add(r.id);
    }
    pulled += writeLocal.length;
    const newest = raw.reduce((m, r) => (instant(String(r.synced_at)) > instant(m) ? String(r.synced_at) : m), String(raw[0]!.synced_at));
    cursor.pull[name] = newest;
  }

  for (const [name, table] of SYNC_TABLES) {
    const changed = (await db
      .select()
      .from(table)
      .where(and(eq(table.user_id, userId), cursor.push ? gte(table.updated_at, cursor.push) : undefined))) as Row[];
    const won = winners.get(name) ?? [];
    const wonIds = new Set(won.map((r) => r.id));
    const rows = [...won, ...changed.filter((r) => !written.has(r.id) && !wonIds.has(r.id))];
    for (const part of chunks(rows)) await remote.push(name, part);
    pushed += rows.length;
  }
  // Saved only once every push went through: a failed run pulls again (identical rows are skipped), so a local row
  // that beat a remote one is never left off the server. Rows written during this run have updated_at >= startedAt,
  // so the next run pushes them (`gte`).
  cursor.push = startedAt;
  store.setItem(CURSOR_KEY, JSON.stringify(cursor));
  return { pulled, pushed };
}

/**
 * Postgres keeps one profile per user (`unique (user_id)`). A device that made its own profile before its first pull
 * holds it under another id; move it to the server's id so LWW decides between the two instead of the push failing.
 */
async function rekeyProfile(db: Db, remote: Row[]) {
  for (const r of remote) {
    const [l] = await db.select().from(s.profile).where(and(eq(s.profile.user_id, r.user_id!), ne(s.profile.id, r.id)));
    if (!l) continue;
    await db.delete(s.profile).where(eq(s.profile.id, l.id));
    await db.insert(s.profile).values({ ...l, id: r.id }).onConflictDoNothing();
  }
}

/** Sign-out: drop every row from this device (hard delete, local only), forget the cursor, and re-seed the shared rows. */
export async function wipeLocalData(db: Db, store: KeyValue): Promise<void> {
  for (const [, table] of [...SYNC_TABLES].reverse()) await db.delete(table).where(isNotNull(table.id));
  store.removeItem(CURSOR_KEY);
  await seedExercises(db);
  await seedCommonFoods(db);
}

/** True when the device holds another account's rows (it lost its session without signing out); wipe before syncing. */
export async function hasForeignRows(db: Db, userId: string): Promise<boolean> {
  for (const [, table] of SYNC_TABLES)
    if ((await db.select({ id: table.id }).from(table).where(and(isNotNull(table.user_id), ne(table.user_id, userId))).limit(1)).length) return true;
  return false;
}

/** Rows not yet pushed, for the sign-out warning. */
export async function pendingChanges(db: Db, userId: string, store: KeyValue): Promise<number> {
  const { push } = readCursor(store, userId);
  let n = 0;
  for (const [, table] of SYNC_TABLES)
    n += (await db.select({ id: table.id }).from(table).where(and(eq(table.user_id, userId), push ? gte(table.updated_at, push) : undefined))).length;
  return n;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
export type SyncState = { status: SyncStatus; lastSyncedAt: string | null };

/**
 * Runs `run` one at a time: a call during a run waits for it and queues exactly one more run, so two syncs never race
 * and a write made mid-sync still goes out. Never rejects; failures become the `offline` / `error` status.
 */
export function createSyncController(run: () => Promise<void>, { debounceMs = 2000, clock = () => new Date().toISOString() } = {}) {
  let state: SyncState = { status: 'idle', lastSyncedAt: null };
  let inflight: Promise<void> | null = null;
  let again = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const set = (next: Partial<SyncState>) => {
    state = { ...state, ...next };
    for (const l of listeners) l();
  };

  function syncNow(): Promise<void> {
    clearTimeout(timer);
    if (inflight) {
      again = true;
      return inflight;
    }
    inflight = (async () => {
      do {
        again = false;
        set({ status: 'syncing' });
        try {
          await run();
          set({ status: 'synced', lastSyncedAt: clock() });
        } catch (e) {
          set({ status: e instanceof SyncOffline ? 'offline' : 'error' });
        }
      } while (again);
    })().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  return {
    syncNow,
    /** Debounced: many writes in a row cause one sync. */
    schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => void syncNow(), debounceMs);
    },
    /** Resolves once no run is in flight. */
    settled: () => inflight ?? Promise.resolve(),
    reset() {
      clearTimeout(timer);
      again = false;
      set({ status: 'idle', lastSyncedAt: null });
    },
    get: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}
