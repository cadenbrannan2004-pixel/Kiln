# 020 · Sign in with an emailed code
Owner: antigravity   Branch: task/020-sign-in   Depends: —
Contract: Supabase email OTP through the existing client in `apps/app/src/db/supabase.ts`: `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })`, then `supabase.auth.verifyOtp({ email, token, type: 'email' })`. No redirect URLs or deep links. Session state from `supabase.auth.getSession()` + `onAuthStateChange`. The gate only checks that a stored session exists (offline-first: an expired token offline still opens the app; supabase-js refreshes it when back online). `session.user.id` is the `userId` every data-layer write takes (018/019). Decision 2026-12-11 (sign-in moved to M2).
Files to touch: `apps/app/src/app/_layout.tsx` (auth gate: no session → `/sign-in`), `apps/app/src/app/sign-in.tsx` (new), `apps/app/src/auth.ts` (new: `useSession()` hook returning `{ session, loading }`, and `useUserId()` that throws if called without a session)
Do not touch: `apps/app/src/db/**`, `apps/app/src/data/**`, `packages/core/**`, `supabase/**`
Human first: Supabase dashboard → Authentication → Users → Add user → Create new user (your email, Auto Confirm on). Authentication → Emails → "Magic Link" template: add `{{ .Token }}` so the email shows the 6-digit code.
Acceptance:
- [ ] Email step: one field, send button, inline error for an invalid email or a refused send (e.g. unknown email, rate limit)
- [ ] Code step: 6-digit numeric field, verify, "resend code", "use a different email"; a wrong code shows an error and keeps the email
- [ ] After verifying, the app lands on `/`; a reload or app restart stays signed in; with the network off, a signed-in app still opens
- [ ] A sign-out button exists somewhere reachable (temporary placement is fine)
- [ ] Screenshots at 360px and 1280px of both steps; `pnpm check` green
