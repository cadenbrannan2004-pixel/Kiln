import { expect, it, vi } from 'vitest';

import { chunkedStore } from './sessionStore';

vi.mock('expo-sqlite/localStorage/install', () => ({}));
vi.mock('expo-secure-store', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

function backend() {
  const map = new Map<string, string>();
  const set = (k: string, v: string) => {
    if (new TextEncoder().encode(v).length > 2048) throw new Error('SecureStore: value over 2048 bytes');
    map.set(k, v);
  };
  return { map, b: { get: (k: string) => map.get(k) ?? null, set, remove: async (k: string) => void map.delete(k) } };
}

it('round-trips a session bigger than one SecureStore value, splitting on code points', () => {
  const { b, map } = backend();
  const s = chunkedStore(b);
  const session = JSON.stringify({ access_token: 'x'.repeat(3000), user: { name: '😀'.repeat(700) } }); // 4-byte chars across boundaries
  s.setItem('sb-auth', session);
  expect(s.getItem('sb-auth')).toBe(session);
  expect(Number(map.get('sb-auth.n'))).toBeGreaterThan(4);
});

it('a shorter value drops the leftover chunks; remove clears every key; a missing chunk reads as no session', async () => {
  const { b, map } = backend();
  const s = chunkedStore(b);
  s.setItem('k', 'a'.repeat(1600));
  s.setItem('k', 'short');
  await Promise.resolve();
  expect(s.getItem('k')).toBe('short');
  expect([...map.keys()].sort()).toEqual(['k.0', 'k.n']);

  s.setItem('k', 'b'.repeat(1200));
  map.delete('k.1');
  expect(s.getItem('k')).toBeNull();

  await s.removeItem('k');
  expect(map.size).toBe(0);
  expect(s.getItem('k')).toBeNull();
});

it('moves a session saved by an older build out of localStorage once', () => {
  const { b } = backend();
  const old = new Map([['sb-auth', '{"user":{"id":"u"}}']]);
  const legacy = { getItem: (k: string) => old.get(k) ?? null, removeItem: (k: string) => void old.delete(k) };
  const s = chunkedStore(b, legacy);
  expect(s.getItem('sb-auth')).toBe('{"user":{"id":"u"}}');
  expect(old.size).toBe(0);
  expect(s.getItem('sb-auth')).toBe('{"user":{"id":"u"}}');
  expect(s.getItem('other')).toBeNull();
});
