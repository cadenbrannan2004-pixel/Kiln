import 'expo-sqlite/localStorage/install';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Where supabase-js keeps the auth session (card 044, PDR §7). Native: the Keychain / Android Keystore via
// expo-secure-store, which rejects values over 2048 bytes, so a value is split into chunks of at most 500 code points
// (<= 2000 UTF-8 bytes, never splitting a surrogate pair). Web: localStorage, as before.

type Backend = { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): Promise<void> };
export type SessionStore = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): Promise<void> };

const CHUNK = 500;

/** `<key>.n` holds the chunk count, `<key>.0` … the chunks. A missing chunk reads as no session. */
export function chunkedStore(b: Backend, legacy?: Pick<Storage, 'getItem' | 'removeItem'>): SessionStore {
  const store: SessionStore = {
    getItem(k) {
      const n = Number(b.get(`${k}.n`));
      if (!n) {
        // Move a session saved by an older build (expo-sqlite localStorage) into secure storage once.
        const old = legacy?.getItem(k) ?? null;
        if (old !== null) {
          store.setItem(k, old);
          legacy!.removeItem(k);
        }
        return old;
      }
      const parts = Array.from({ length: n }, (_, i) => b.get(`${k}.${i}`));
      return parts.every((p) => p !== null) ? parts.join('') : null;
    },
    setItem(k, v) {
      const cps = Array.from(v);
      const parts = Array.from({ length: Math.max(1, Math.ceil(cps.length / CHUNK)) }, (_, i) => cps.slice(i * CHUNK, (i + 1) * CHUNK).join(''));
      const before = Number(b.get(`${k}.n`)) || 0;
      parts.forEach((p, i) => b.set(`${k}.${i}`, p));
      b.set(`${k}.n`, String(parts.length));
      // Leftover chunks past the new count are never read, so a failed delete is harmless.
      for (let i = parts.length; i < before; i++) b.remove(`${k}.${i}`).catch(() => {});
    },
    async removeItem(k) {
      const n = Number(b.get(`${k}.n`)) || 0;
      await b.remove(`${k}.n`);
      await Promise.all(Array.from({ length: n }, (_, i) => b.remove(`${k}.${i}`)));
    },
  };
  return store;
}

const web: SessionStore = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: async (k) => localStorage.removeItem(k),
};

export const sessionStore: SessionStore =
  Platform.OS === 'web'
    ? web
    : chunkedStore(
        { get: (k) => SecureStore.getItem(k), set: (k, v) => SecureStore.setItem(k, v), remove: (k) => SecureStore.deleteItemAsync(k) },
        { getItem: (k) => localStorage.getItem(k), removeItem: (k) => localStorage.removeItem(k) },
      );
