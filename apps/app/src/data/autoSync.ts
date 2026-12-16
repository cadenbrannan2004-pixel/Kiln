import 'expo-sqlite/localStorage/install';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { dbReady } from '../db/client';
import { supabase } from '../db/supabase';
import { clearFoodSearchCache } from './foodSearch';
import { createSyncController, hasForeignRows, pendingChanges, type Remote, syncOnce, SyncOffline, wipeLocalData } from './sync';

// Runs sync in the background (card 044): on sign-in / launch, when the app comes back to the foreground, and 2 s after
// the last local write. Never throws into the UI; one sync at a time (createSyncController).

const PAGE = 1000; // PostgREST's default max rows per request

// postgrest-js reports a failed fetch (no network) as status 0 instead of throwing.
const fail = (status: number, message: string) => (status === 0 ? new SyncOffline(message) : new Error(message));

const remote: Remote = {
  async pull(table, since) {
    const out: Record<string, unknown>[] = [];
    for (let from = 0; ; from += PAGE) {
      const base = supabase.from(table).select('*');
      const { data, error, status } = await (since ? base.gt('synced_at', since) : base)
        .order('synced_at')
        .order('id')
        .range(from, from + PAGE - 1);
      if (error) throw fail(status, error.message);
      out.push(...(data as Record<string, unknown>[]));
      if (data.length < PAGE) return out;
    }
  },
  async push(table, rows) {
    const { error, status } = await supabase.from(table).upsert(rows, { onConflict: 'id' });
    if (error) throw fail(status, error.message);
  },
};

let userId: string | null = null;
let wiping: Promise<void> = Promise.resolve();
let subs: { remove(): void }[] = [];
// Sync's own writes (pulled rows, a re-seed) fire the change listener too; ignore those instead of scheduling a
// redundant run. ponytail: change events reach JS asynchronously (web worker), so the quiet window runs 500 ms past
// the run; a user write in that window is caught by the pending check below, not by the listener. That check also
// counts a pulled row stamped ahead of this device's clock, so clock skew can cost a few extra runs until this clock passes that row, never an endless loop.
let quietUntil = 0;
const QUIET_MS = 500;

const controller = createSyncController(async () => {
  const id = userId;
  if (!id) return;
  await wiping;
  const db = await dbReady;
  quietUntil = Infinity;
  try {
    if (await hasForeignRows(db, id)) await wipeLocalData(db, localStorage);
    if (userId === id) await syncOnce({ db, userId: id, remote, store: localStorage });
  } finally {
    quietUntil = Date.now() + QUIET_MS;
  }
  // A write made while this run was going out has updated_at after its push cursor: send it on the next one.
  if (userId === id && (await pendingChanges(db, id, localStorage)) > 0) controller.schedule();
});

export function startAutoSync(id: string): void {
  if (userId === id) return;
  stopAutoSync();
  userId = id;
  subs = [
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void controller.syncNow();
    }),
    addDatabaseChangeListener(() => {
      if (userId && Date.now() > quietUntil) controller.schedule();
    }),
  ];
  void controller.syncNow();
}

export function stopAutoSync(): void {
  userId = null;
  for (const s of subs) s.remove();
  subs = [];
  controller.reset();
}

/** Sign-out: stop syncing, let a running sync finish, then drop the account's rows, cursor and search cache. */
export function wipeDevice(): Promise<void> {
  stopAutoSync();
  wiping = (async () => {
    await controller.settled();
    clearFoodSearchCache();
    await wipeLocalData(await dbReady, localStorage);
  })().catch(() => {
    // the next sign-in's hasForeignRows check wipes whatever is left
  });
  return wiping;
}

export const syncNow = (): Promise<void> => controller.syncNow();

/** Local rows that haven't reached the server yet. */
export const unsyncedChanges = async (id: string): Promise<number> => pendingChanges(await dbReady, id, localStorage);

/** Calls `fn` after each finished sync (it may have pulled another device's edits). Returns the unsubscribe. */
export const onSynced = (fn: () => void): (() => void) =>
  controller.subscribe(() => {
    if (controller.get().status === 'synced') fn();
  });

export const useSyncState = () => useSyncExternalStore(controller.subscribe, controller.get, controller.get);
