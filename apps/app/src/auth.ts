import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { wipeDevice } from './data/autoSync';
import { sessionStore } from './db/sessionStore';
import { supabase } from './db/supabase';

// Matches supabase-js's storageKey derivation (supabase.ts already validates the env var).
const STORAGE_KEY = `sb-${new URL(process.env.EXPO_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]}-auth-token`;

export type SessionState = {
  session: Session | null;
  loading: boolean;
  /** Set while a brand-new account verifies, until the confirmation screen is dismissed. */
  newAccount: boolean;
};

function readStoredSession(): Session | null {
  try {
    const raw = sessionStore.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'user' in parsed &&
      typeof (parsed as { user?: { id?: unknown } }).user?.id === 'string' &&
      (parsed as { user: { id: string } }).user.id.length > 0
    ) {
      return parsed as Session;
    }
    return null;
  } catch {
    return null;
  }
}

async function loadInitialSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (data.session) return data.session;
  if (error && isAuthRetryableFetchError(error)) return readStoredSession();
  return null;
}

// Seed from the stored session synchronously so an offline launch with an expired access token
// opens immediately instead of stalling during supabase-js's ~25s refresh retry backoff.
const initialStored = readStoredSession();
let state: SessionState = initialStored
  ? { session: initialStored, loading: false, newAccount: false }
  : { session: null, loading: true, newAccount: false };

const listeners = new Set<() => void>();
let activeSub: { unsubscribe: () => void } | null = null;
let loadId = 0;

function setState(patch: Partial<SessionState>) {
  const next = { ...state, ...patch };
  if (state.session === next.session && state.loading === next.loading && state.newAccount === next.newAccount) return;
  state = next;
  for (const listener of listeners) listener();
}

function startAuth() {
  if (activeSub) return;
  const id = ++loadId;
  let eventReceived = false;

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    // GoTrueClient emits INITIAL_SESSION(null) on an offline retryable refresh error;
    // let loadInitialSession() own initial load so it doesn't drop the stored session.
    if (event === 'INITIAL_SESSION') return;
    eventReceived = true;
    // A signed-out session can't still be awaiting its new-account confirmation (e.g. sign-out from another tab).
    setState(session ? { session, loading: false } : { session, loading: false, newAccount: false });
  });
  activeSub = subscription;

  void loadInitialSession()
    .then((session) => {
      if (loadId !== id || eventReceived) return;
      setState({ session, loading: false });
    })
    .catch(() => {
      if (loadId !== id || eventReceived) return;
      setState({ session: null, loading: false });
    });
}

function stopAuth() {
  loadId += 1;
  activeSub?.unsubscribe();
  activeSub = null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startAuth();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopAuth();
  };
}

const getSnapshot = () => state;

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useUserId(): string {
  const { session } = useSession();
  if (!session?.user.id) {
    throw new Error('useUserId() requires an active session');
  }
  return session.user.id;
}

/** Sign-up sets this before verifying so the first signed-in render is the confirmation screen. */
export function setNewAccount(newAccount: boolean): void {
  setState({ newAccount });
}

export function signOutLocal(): void {
  // Invalidate any in-flight initial refresh, clear the stored session + UI state immediately,
  // and ask supabase-js to clean up locally (GoTrueClient._signOut returns early without
  // emitting SIGNED_OUT when offline with an expired access token).
  loadId += 1;
  setState({ session: null, loading: false, newAccount: false });
  void sessionStore.removeItem(STORAGE_KEY).catch(() => {
    // ignore storage errors; signOut below still runs
  });
  void supabase.auth.signOut({ scope: 'local' });
  // Nothing of this account stays on the device (PDR §7): its rows, sync cursor and search cache.
  void wipeDevice();
}
