# 032 · Welcome, log-in and sign-up flow
Owner: claude   Branch: task/032-welcome-auth-flow   Depends: 020, 028, 029
Contract: `supabase.auth.signInWithOtp` + `verifyOtp` (6-digit email code, as in 020/028). Log in sends with `shouldCreateUser: false`; GoTrue answers an email with no account with error code `otp_disabled`. Sign up asks the same way first (an existing account gets a log-in code and a note instead), then sends with `shouldCreateUser: true` (`signup_disabled` when the project has sign-ups off). A verified sign-up sets `newAccount` in `auth.ts` before `verifyOtp`, so the first signed-in render is `/welcome`; `_layout.tsx` guards the app on `session && !newAccount` and `/welcome` on `session && newAccount`. Visual system per `DESIGN.md` (one cream card per screen, tokens from `theme.ts`, pieces from `ui.tsx`).
Files to touch: `apps/app/src/app/sign-in.tsx`, `apps/app/src/app/welcome.tsx` (new), `apps/app/src/auth.ts`, `apps/app/src/app/_layout.tsx`, `docs/decisions.md`, `AGENTS.md`, `docs/tasks/032-welcome-auth-flow.md` (this card)
Do not touch: `packages/core/**`, `apps/app/src/data/**`, `apps/app/src/db/**`, `supabase/**`
Acceptance:
- [x] Signed out, `/sign-in` opens on a welcome view that says what Kiln does (food search and barcode scan, daily targets, training and PRs, offline across phone and desktop) on one cream card, with two options: Create an account and Log in
- [x] Log in: email → 6-digit code with auto-verify, resend cooldown and "Use a different email" as before (028); an email with no account shows "There's no Kiln account for that email" instead of a generic error; a link switches to Sign up
- [x] Sign up: a "New account" badge, its own heading ("Create your Kiln account"), copy and button labels, and a link back to Log in; an email that already has an account gets a log-in code and a note saying so, never a second account
- [x] After a new account verifies, the app opens `/welcome` ("Your Kiln account is ready", next steps) before Today; "Set my targets" opens Targets over Today, "Go to Today" opens Today; neither shows again
- [x] Signed out, every app route (and `/welcome`) still lands on `/sign-in`; a normal log-in still lands on Today
- [x] Screenshots at 360px and 1280px; `pnpm check` green
- [ ] Human: turn on sign-ups for the hosted project (Supabase dashboard → Authentication → Sign In / Providers → "Allow new users to sign up"); until then Sign up shows "New accounts can't be created right now."
- [ ] Human: make the **Confirm signup** email template show the code (Authentication → Email Templates → Confirm signup: include `{{ .Token }}`, as the Magic Link template already does since 020); a brand-new user's first code is sent with that template, and the default one has only a link
