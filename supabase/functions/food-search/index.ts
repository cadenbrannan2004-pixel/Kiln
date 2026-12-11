import { createClient } from '@supabase/supabase-js';

import { makeHandler } from './handler.ts';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const usdaKey = Deno.env.get('USDA_API_KEY') ?? '';
if (!usdaKey) console.error('food-search: USDA_API_KEY is not set; USDA results will be null');

Deno.serve(
  makeHandler({
    fetch,
    usdaKey,
    verifyUser: async (jwt) => {
      const { data, error } = await supabase.auth.getClaims(jwt);
      return !error && data?.claims.role === 'authenticated' && typeof data.claims.sub === 'string';
    },
  }),
);
