# 003 · Supabase client
Owner: claude   Branch: task/003-supabase-client   Depends: 000
Contract: `import { supabase } from '@/db/supabase'` (or relative). Publishable key only; never a secret/service key in the app.
Files to touch: apps/app/package.json, pnpm-lock.yaml, apps/app/src/db/supabase.ts, apps/app/.env.example
Do not touch: screens, supabase/migrations
Acceptance:
- [x] `@supabase/supabase-js` added (Expo app, so no `@supabase/ssr`: that is Next.js-only)
- [x] Session persisted with `expo-sqlite/localStorage` (existing dep), auto-refresh tied to AppState on native
- [x] Missing env vars throw a clear error; `.env.local` is gitignored, `.env.example` committed
- [x] Project reachable: `/auth/v1/health` 200; anon `select` on `profile` denied (RLS/grants hold)
- [x] `pnpm check` green
