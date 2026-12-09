/// <reference types="node" />
// Guards the security headers in vercel.json (card 015). The app's web DB needs cross-origin isolation:
// expo-sqlite uses SharedArrayBuffer, and with isolation on Expo starts its worker from a blob: URL.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rule = { source: string; headers: { key: string; value: string }[] };
const config = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')) as { headers: Rule[] };
const all = new Map(config.headers.find((r) => r.source === '/(.*)')!.headers.map((h) => [h.key, h.value]));
const csp = new Map(
  all.get('Content-Security-Policy')!.split(';').map((d) => {
    const [name, ...values] = d.trim().split(/\s+/);
    return [name, values] as const;
  }),
);

describe('vercel.json headers on every path', () => {
  it.each([
    ['Cross-Origin-Opener-Policy', 'same-origin'],
    ['Cross-Origin-Embedder-Policy', 'require-corp'],
    ['X-Content-Type-Options', 'nosniff'],
    ['Referrer-Policy', 'no-referrer'],
  ])('%s: %s', (key, value) => expect(all.get(key)).toBe(value));

  it('sends HSTS for at least a year', () => {
    expect(Number(/max-age=(\d+)/.exec(all.get('Strict-Transport-Security')!)?.[1])).toBeGreaterThanOrEqual(31_536_000);
  });

  it('CSP allows no inline or eval script, no plugins, no framing', () => {
    expect(csp.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    expect(csp.get('base-uri')).toEqual(["'none'"]);
  });

  it('CSP lets the SQLite worker start and reach only this origin and the Supabase project', () => {
    expect(csp.get('worker-src')).toEqual(["'self'", 'blob:']);
    expect(csp.get('connect-src')!.every((s) => s === "'self'" || /^(https|wss):\/\/hhoyueqefgwgsjbwlglo\.supabase\.co$/.test(s))).toBe(true);
  });
});
