import { describe, expect, it, vi } from 'vitest';

import { installWebCrypto } from './webcrypto';

// Node's WebCrypto stands in for expo-crypto's native digest and random source.
vi.mock('expo-crypto', () => ({
  digest: (algorithm: string, data: BufferSource) => crypto.subtle.digest(algorithm, data),
  getRandomValues: <T extends ArrayBufferView>(array: T) => crypto.getRandomValues(array as never),
}));

// RFC 7636 appendix B.
const VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

// The same steps supabase-js takes in generatePKCEChallenge.
async function s256(c: Partial<Crypto>): Promise<string> {
  const hash = await c.subtle!.digest('SHA-256', new TextEncoder().encode(VERIFIER));
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

describe('installWebCrypto', () => {
  it('installs digest and getRandomValues when crypto is missing', async () => {
    const host: { crypto?: Partial<Crypto> } = {};
    installWebCrypto(host);
    expect(await s256(host.crypto!)).toBe(CHALLENGE);
    const bytes = host.crypto!.getRandomValues!(new Uint32Array(56));
    expect(bytes.some((b) => b !== 0)).toBe(true);
  });

  it('accepts an algorithm object as well as a name', async () => {
    const host: { crypto?: Partial<Crypto> } = {};
    installWebCrypto(host);
    const a = await host.crypto!.subtle!.digest({ name: 'SHA-256' }, new TextEncoder().encode(VERIFIER));
    const b = await host.crypto!.subtle!.digest('SHA-256', new TextEncoder().encode(VERIFIER));
    expect(new Uint8Array(a)).toEqual(new Uint8Array(b));
  });

  it('keeps an existing getRandomValues and adds only subtle', async () => {
    const getRandomValues = vi.fn() as unknown as Crypto['getRandomValues'];
    const host: { crypto?: Partial<Crypto> } = { crypto: { getRandomValues } };
    installWebCrypto(host);
    expect(host.crypto!.getRandomValues).toBe(getRandomValues);
    expect(await s256(host.crypto!)).toBe(CHALLENGE);
  });

  it('replaces nothing when WebCrypto is complete (browsers)', () => {
    const subtle = {} as SubtleCrypto;
    const getRandomValues = vi.fn() as unknown as Crypto['getRandomValues'];
    const host: { crypto?: Partial<Crypto> } = { crypto: { subtle, getRandomValues } };
    installWebCrypto(host);
    expect(host.crypto!.subtle).toBe(subtle);
    expect(host.crypto!.getRandomValues).toBe(getRandomValues);
  });
});
