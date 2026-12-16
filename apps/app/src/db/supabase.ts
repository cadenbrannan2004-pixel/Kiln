import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { sessionStore } from './sessionStore';
import { installWebCrypto } from './webcrypto';

// Hermes has no WebCrypto; without it supabase-js makes the PKCE verifier with Math.random and sends a
// `plain` challenge. Browsers have their own.
if (Platform.OS !== 'web') installWebCrypto();

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see apps/app/.env.example)');

// Session persists in the Keychain / Keystore on native and localStorage on web (sessionStore.ts).
export const supabase = createClient(url, key, {
  auth: {
    storage: sessionStore,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce', // auth code exchange; implicit flow would put tokens in the redirect URL
  },
});

// Native has no tab-visibility events, so refresh tokens only while the app is foregrounded.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) =>
    s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh(),
  );
}
