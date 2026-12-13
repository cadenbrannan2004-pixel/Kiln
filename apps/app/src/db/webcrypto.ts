import { type CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

// `subtle` is read-only in lib.dom; here it is being installed, so drop the modifier.
type CryptoHost = { crypto?: { -readonly [K in keyof Crypto]?: Crypto[K] } };

/**
 * supabase-js builds the PKCE challenge with WebCrypto. Hermes lacks `crypto.subtle`, so without
 * this it falls back to the `plain` method (and to Math.random for the verifier if `crypto` is
 * missing too). Fills in only what is missing, from expo-crypto.
 */
export function installWebCrypto(host: CryptoHost = globalThis as CryptoHost): void {
  const c = (host.crypto ??= {});
  if (typeof c.getRandomValues !== 'function') c.getRandomValues = getRandomValues as Crypto['getRandomValues'];
  if (typeof c.subtle === 'undefined') {
    // Digest only. supabase-js getClaims() sees any `subtle` and calls importKey/verify instead of
    // falling back to getUser(), so on native read the user with getUser(), never getClaims().
    c.subtle = {
      digest: (algorithm: AlgorithmIdentifier, data: BufferSource) =>
        digest((typeof algorithm === 'string' ? algorithm : algorithm.name).toUpperCase() as CryptoDigestAlgorithm, data),
    } as SubtleCrypto;
  }
}
