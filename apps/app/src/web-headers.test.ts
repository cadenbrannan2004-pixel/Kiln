/// <reference types="node" />
// Pins the security headers in vercel.json (card 015): any change to them, looser or stricter, must show up in
// this file's diff too. The web DB needs cross-origin isolation (expo-sqlite uses SharedArrayBuffer), and once
// isolated Expo starts its worker from a blob: URL, hence `worker-src blob:`.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Rule = { source: string; headers: { key: string; value: string }[] };
const config = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8')) as { headers: Rule[] };
const everyPath = config.headers.filter((r) => r.source === '/(.*)');
const headers = Object.fromEntries(everyPath.flatMap((r) => r.headers).map((h) => [h.key, h.value]));

describe('vercel.json headers on every path', () => {
  it('has exactly one catch-all rule with no repeated header', () => {
    expect(everyPath).toHaveLength(1);
    expect(Object.keys(headers)).toHaveLength(everyPath[0].headers.length);
  });

  it('sends exactly the reviewed headers', () => {
    const { 'Content-Security-Policy': _csp, ...rest } = headers;
    expect(rest).toEqual({
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
    });
  });

  // A list, not a map: browsers obey the first copy of a repeated directive, so a duplicate must fail here.
  it('sends exactly the reviewed CSP directives, each once', () => {
    expect(headers['Content-Security-Policy'].split(';').map((d) => d.trim())).toEqual([
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "connect-src 'self' https://hhoyueqefgwgsjbwlglo.supabase.co wss://hhoyueqefgwgsjbwlglo.supabase.co",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ]);
  });
});
