import { eq } from 'drizzle-orm';
import { beforeEach, expect, it, vi } from 'vitest';

import { bodyweight, exercise, food, food_log, profile, workout_set } from '../db/schema';
import { seedCommonFoods } from './foods';
import { FOOD_SEED } from './foodSeed';
import { loadDay, logFood } from './log';
import type { Db } from './rows';
import {
  createSyncController,
  hasForeignRows,
  CURSOR_KEY,
  type KeyValue,
  pendingChanges,
  type Remote,
  SYNC_TABLES,
  syncOnce,
  SyncOffline,
  type TableName,
  wipeLocalData,
} from './sync';
import { listBodyweight, loadProfile, logBodyweight, saveProfile } from './targets';
import { testDb } from './test-db';
import { getSessionDetail, logSet, seedExercises, startSession } from './training';

vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

const user = crypto.randomUUID();
const banana = FOOD_SEED.find((f) => f.slug === 'banana')!.id;
const deadlift = '0844e902-484a-51aa-8e92-94a7d8b69daa';
const DAY = '2026-12-16';

type ServerRow = Record<string, unknown> & { id: string; user_id: string | null; synced_at: string };

/**
 * In-memory Supabase: stamps `synced_at` from its own clock (the trigger), applies RLS (own rows only, no seed writes),
 * the FKs a push can break, and `unique (user_id)` on profile. Postgres sends timestamps as `+00:00`.
 */
function fakeServer(auth: string) {
  const tables = new Map<TableName, Map<string, ServerRow>>(SYNC_TABLES.map(([n]) => [n, new Map()]));
  let clock = Date.parse('2027-01-01T00:00:00Z');
  const stamp = () => new Date((clock += 1000)).toISOString().replace('Z', '+00:00');
  const has = (t: TableName, id: unknown) => tables.get(t)!.has(String(id));
  const FKS: Partial<Record<TableName, [string, TableName][]>> = {
    meal_template_item: [['template_id', 'meal_template'], ['food_id', 'food']],
    food_log: [['meal_id', 'meal'], ['food_id', 'food']],
    workout_template_item: [['template_id', 'workout_template'], ['exercise_id', 'exercise']],
    workout_session: [['template_id', 'workout_template']],
    workout_set: [['session_id', 'workout_session'], ['exercise_id', 'exercise']],
  };
  const pushes: { table: TableName; rows: Record<string, unknown>[] }[] = [];
  let offline = false;

  const remote: Remote = {
    async pull(table, since) {
      if (offline) throw new SyncOffline();
      return [...tables.get(table)!.values()].filter((r) => since === null || Date.parse(r.synced_at) > Date.parse(since)).map((r) => ({ ...r }));
    },
    async push(table, rows) {
      if (offline) throw new SyncOffline();
      pushes.push({ table, rows });
      for (const r of rows) {
        if (r.user_id !== auth) throw new Error(`RLS: ${table} row ${String(r.id)} is not the user's`);
        for (const [col, parent] of FKS[table] ?? []) if (r[col] !== null && !has(parent, r[col])) throw new Error(`FK: ${table}.${col}`);
        if (table === 'profile' && [...tables.get('profile')!.values()].some((p) => p.user_id === r.user_id && p.id !== r.id))
          throw new Error('23505 profile_user_id_key');
        const ts = (v: unknown) => (typeof v === 'string' && /T.*Z$/.test(v) ? v.replace('Z', '+00:00') : v);
        tables.get(table)!.set(String(r.id), { ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, ts(v)])), synced_at: stamp() } as ServerRow);
      }
    },
  };
  return {
    remote,
    tables,
    pushes,
    setOffline: (v: boolean) => (offline = v),
    /** The seed migration: shared rows already on the server. */
    async seed() {
      const db = testDb();
      await seedExercises(db);
      await seedCommonFoods(db);
      for (const r of [...(await db.select().from(exercise)), ...(await db.select().from(food))])
        tables.get('primary_muscle' in r ? 'exercise' : 'food')!.set(r.id, { ...r, synced_at: stamp() });
    },
    /** Another client writes straight to the server. */
    put(table: TableName, row: Record<string, unknown>) {
      tables.get(table)!.set(String(row.id), { ...row, synced_at: stamp() } as ServerRow);
    },
  };
}

function memoryStore(): KeyValue & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

async function device(): Promise<Db> {
  const db = testDb();
  await seedExercises(db);
  await seedCommonFoods(db);
  return db;
}

let server: ReturnType<typeof fakeServer>;
let phone: Db;
let desktop: Db;
let phoneStore: ReturnType<typeof memoryStore>;
let desktopStore: ReturnType<typeof memoryStore>;
// The push cursor is inclusive (a write in the sync's own millisecond is sent again, never missed), so tests step past it.
const sync = async (db: Db, store: KeyValue) => {
  await new Promise((r) => setTimeout(r, 2));
  return syncOnce({ db, userId: user, remote: server.remote, store });
};

beforeEach(async () => {
  server = fakeServer(user);
  await server.seed();
  phone = await device();
  desktop = await device();
  phoneStore = memoryStore();
  desktopStore = memoryStore();
});

it('an edit on the phone appears on the desktop: a meal of a seed food and a set on a seed exercise', async () => {
  await logFood(phone, user, { date: DAY, minute_of_day: 480 }, { food_id: banana, grams: 120 });
  const session = await startSession(phone, user);
  await logSet(phone, user, { session_id: session.id, exercise_id: deadlift, reps: 5, kg: 140 });
  await logBodyweight(phone, user, DAY, 82.5);

  const up = await sync(phone, phoneStore);
  expect(up.pushed).toBe(5); // meal, food_log, bodyweight, session, set
  const down = await sync(desktop, desktopStore);
  expect(down.pulled).toBe(5);

  const day = await loadDay(desktop, DAY);
  expect(day.meals).toHaveLength(1);
  expect(day.total.kcal).toBeCloseTo((await loadDay(phone, DAY)).total.kcal);
  const detail = await getSessionDetail(desktop, session.id);
  expect(detail.blocks[0]!.sets.map((s) => [s.reps, s.kg])).toEqual([[5, 140]]);
  expect((await listBodyweight(desktop)).map((b) => b.kg)).toEqual([82.5]);
});

it('pushes parents before children and never pushes a shared seed row', async () => {
  await logFood(phone, user, { date: DAY, minute_of_day: 480 }, { food_id: banana, grams: 120 }); // fake server throws on a bad FK order
  await sync(phone, phoneStore);
  const order = server.pushes.map((p) => p.table);
  expect(order).toEqual(['meal', 'food_log']);
  expect(server.pushes.flatMap((p) => p.rows).every((r) => r.user_id === user)).toBe(true);
});

it('a second sync with nothing new pushes and writes nothing', async () => {
  await logBodyweight(phone, user, DAY, 80);
  await sync(phone, phoneStore);
  await sync(desktop, desktopStore);
  server.pushes.length = 0;
  expect(await sync(phone, phoneStore)).toEqual({ pulled: 0, pushed: 0 });
  expect(await sync(desktop, desktopStore)).toEqual({ pulled: 0, pushed: 0 });
  expect(server.pushes).toEqual([]);
});

it('an edit made offline and pushed later still reaches a device that synced in between', async () => {
  const offline = await logBodyweight(phone, user, DAY, 81); // written now, pushed later
  await new Promise((r) => setTimeout(r, 5));
  await logBodyweight(desktop, user, '2026-12-17', 80);
  await sync(desktop, desktopStore); // desktop's cursor passes the phone row's updated_at
  await sync(phone, phoneStore); // the old edit goes up now
  await sync(desktop, desktopStore);
  expect((await desktop.select().from(bodyweight).where(eq(bodyweight.id, offline.id))).map((b) => b.kg)).toEqual([81]);
});

it('last write wins on both devices, and a soft delete travels as deleted_at', async () => {
  const row = await logBodyweight(phone, user, DAY, 80);
  await sync(phone, phoneStore);
  await sync(desktop, desktopStore);

  await phone.update(bodyweight).set({ kg: 79, updated_at: '2027-02-01T10:00:00.000Z' }).where(eq(bodyweight.id, row.id));
  await desktop.update(bodyweight).set({ kg: 78, updated_at: '2027-02-01T11:00:00.000Z', deleted_at: '2027-02-01T11:00:00.000Z' }).where(eq(bodyweight.id, row.id));
  await sync(phone, phoneStore);
  await sync(desktop, desktopStore);
  await sync(phone, phoneStore);

  for (const db of [phone, desktop]) {
    const [b] = await db.select().from(bodyweight).where(eq(bodyweight.id, row.id));
    expect(b).toMatchObject({ kg: 78, deleted_at: '2027-02-01T11:00:00.000Z' });
  }
  expect(server.tables.get('bodyweight')!.get(row.id)!.kg).toBe(78);
  expect(await listBodyweight(phone)).toEqual([]);
});

it('a local row newer than a late remote edit wins and goes back to the server, even before the push cursor', async () => {
  const row = await logBodyweight(phone, user, DAY, 80);
  await sync(phone, phoneStore); // push cursor is now after row.updated_at
  // Another device pushes an older offline edit of the same row.
  server.put('bodyweight', { ...row, kg: 70, updated_at: '2020-01-01T00:00:00+00:00' });
  await sync(phone, phoneStore);
  expect((await phone.select().from(bodyweight).where(eq(bodyweight.id, row.id)))[0]!.kg).toBe(80);
  expect(server.tables.get('bodyweight')!.get(row.id)!.kg).toBe(80);
});

it('pulled timestamps are stored as Z instants, so local text comparisons keep working', async () => {
  server.put('bodyweight', {
    id: crypto.randomUUID(),
    user_id: user,
    date: DAY,
    kg: 80,
    updated_at: '2027-01-05T09:30:00.123456+00:00',
    deleted_at: null,
  });
  await sync(desktop, desktopStore);
  expect((await desktop.select().from(bodyweight))[0]!.updated_at).toBe('2027-01-05T09:30:00.123Z');
});

it('two devices that each made a profile end with one row under the server id, newest fields winning', async () => {
  await saveProfile(phone, user, { height_cm: 180 });
  await sync(phone, phoneStore);
  await new Promise((r) => setTimeout(r, 5));
  await saveProfile(desktop, user, { height_cm: 181, unit_pref: 'lb' }); // before its first pull: a second id
  await sync(desktop, desktopStore); // would hit unique (user_id) without the rekey
  await sync(phone, phoneStore);

  const serverIds = [...server.tables.get('profile')!.keys()];
  expect(serverIds).toHaveLength(1);
  for (const db of [phone, desktop]) {
    expect(await db.select({ id: profile.id }).from(profile)).toEqual([{ id: serverIds[0] }]);
    expect(await loadProfile(db)).toMatchObject({ height_cm: 181, unit_pref: 'lb' });
  }
});

it('a failed push keeps every cursor, so the next run retries the whole exchange', async () => {
  const row = await logBodyweight(phone, user, DAY, 80);
  await sync(phone, phoneStore);
  server.put('bodyweight', { ...row, kg: 70, updated_at: '2020-01-01T00:00:00+00:00' }); // a late, older remote edit
  const cursorBefore = phoneStore.getItem(CURSOR_KEY);
  const push = server.remote.push;
  server.remote.push = async () => {
    throw new SyncOffline();
  };
  await expect(sync(phone, phoneStore)).rejects.toBeInstanceOf(SyncOffline);
  expect(phoneStore.getItem(CURSOR_KEY)).toBe(cursorBefore);
  server.remote.push = push;
  await sync(phone, phoneStore);
  expect(server.tables.get('bodyweight')!.get(row.id)!.kg).toBe(80);
});

it('rejects a remote row that fails its core schema and keeps the cursor', async () => {
  server.put('bodyweight', { id: crypto.randomUUID(), user_id: user, date: DAY, kg: 9000, updated_at: '2027-01-05T09:30:00Z', deleted_at: null });
  await expect(sync(desktop, desktopStore)).rejects.toThrow();
  expect(JSON.parse(desktopStore.getItem(CURSOR_KEY) ?? '{"pull":{}}').pull.bodyweight).toBeUndefined();
});

it('offline: nothing is lost, the cursor stays, and the next sync sends it', async () => {
  await logBodyweight(phone, user, DAY, 80);
  server.setOffline(true);
  await expect(sync(phone, phoneStore)).rejects.toBeInstanceOf(SyncOffline);
  expect(await pendingChanges(phone, user, phoneStore)).toBe(1);
  server.setOffline(false);
  await sync(phone, phoneStore);
  await new Promise((r) => setTimeout(r, 2));
  expect(await pendingChanges(phone, user, phoneStore)).toBe(0);
  expect(server.tables.get('bodyweight')!.size).toBe(1);
});

it('cursors are keyed by user: another account on the device starts from scratch', async () => {
  await logBodyweight(phone, user, DAY, 80);
  await sync(phone, phoneStore);
  const other = crypto.randomUUID();
  expect(await pendingChanges(phone, other, phoneStore)).toBe(0);
  const otherServer = fakeServer(other);
  await syncOnce({ db: desktop, userId: other, remote: otherServer.remote, store: phoneStore });
  expect(JSON.parse(phoneStore.getItem(CURSOR_KEY)!).userId).toBe(other);
});

it('wipeLocalData drops every user row and the cursor, and keeps the shared seed', async () => {
  await logFood(phone, user, { date: DAY, minute_of_day: 480 }, { food_id: banana, grams: 120 });
  const session = await startSession(phone, user);
  await logSet(phone, user, { session_id: session.id, exercise_id: deadlift, reps: 5, kg: 140 });
  await saveProfile(phone, user, { height_cm: 180 });
  await sync(phone, phoneStore);

  await wipeLocalData(phone, phoneStore);
  for (const [, table] of SYNC_TABLES) {
    const rows = (await phone.select().from(table)) as { user_id: string | null }[];
    expect(rows.every((r) => r.user_id === null)).toBe(true);
  }
  expect(await phone.select().from(food_log)).toEqual([]);
  expect(await phone.select().from(workout_set)).toEqual([]);
  expect((await phone.select().from(exercise)).length).toBe((await desktop.select().from(exercise)).length);
  expect((await phone.select().from(food)).length).toBe(FOOD_SEED.length);
  expect(phoneStore.getItem(CURSOR_KEY)).toBeNull();

  // Signing back in pulls everything again.
  await sync(phone, phoneStore);
  expect((await loadDay(phone, DAY)).meals).toHaveLength(1);
});

it('hasForeignRows spots another account left on the device', async () => {
  expect(await hasForeignRows(phone, user)).toBe(false); // shared seed rows don't count
  await logBodyweight(phone, user, DAY, 80);
  expect(await hasForeignRows(phone, user)).toBe(false);
  expect(await hasForeignRows(phone, crypto.randomUUID())).toBe(true);
});

it('controller: concurrent calls never overlap, and a call during a run queues exactly one more', async () => {
  let running = 0;
  let maxRunning = 0;
  let runs = 0;
  let release!: () => void;
  const ctl = createSyncController(async () => {
    runs++;
    running++;
    maxRunning = Math.max(maxRunning, running);
    await new Promise<void>((r) => (release = r));
    running--;
  });
  const a = ctl.syncNow();
  const b = ctl.syncNow();
  const c = ctl.syncNow();
  expect(ctl.get().status).toBe('syncing');
  release();
  await new Promise((r) => setTimeout(r, 0));
  release();
  await Promise.all([a, b, c]);
  expect(runs).toBe(2);
  expect(maxRunning).toBe(1);
  expect(ctl.get().status).toBe('synced');
  expect(ctl.get().lastSyncedAt).not.toBeNull();
});

it('controller: offline and errors become a status, never a rejection; reset clears it', async () => {
  let fail: Error = new SyncOffline();
  const ctl = createSyncController(async () => {
    throw fail;
  });
  const seen: string[] = [];
  const unsubscribe = ctl.subscribe(() => seen.push(ctl.get().status));
  await ctl.syncNow();
  expect(ctl.get().status).toBe('offline');
  fail = new Error('500');
  await ctl.syncNow();
  expect(ctl.get()).toEqual({ status: 'error', lastSyncedAt: null });
  ctl.reset();
  expect(ctl.get().status).toBe('idle');
  unsubscribe();
  expect(seen).toEqual(['syncing', 'offline', 'syncing', 'error', 'idle']);
});

it('controller: schedule debounces a burst of writes into one sync', async () => {
  vi.useFakeTimers();
  try {
    const run = vi.fn(async () => {});
    const ctl = createSyncController(run, { debounceMs: 2000 });
    ctl.schedule();
    await vi.advanceTimersByTimeAsync(1500);
    ctl.schedule();
    await vi.advanceTimersByTimeAsync(1500);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(run).toHaveBeenCalledTimes(1);
    await ctl.settled();
  } finally {
    vi.useRealTimers();
  }
});
