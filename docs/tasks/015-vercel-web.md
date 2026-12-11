# 015 · Web deploy on Vercel with security headers
Owner: claude   Branch: task/015-vercel-web   Depends: 013
Contract: the desktop app is the Expo web export (`expo export --platform web`, `output: single`) served by Vercel from `main`, with every response carrying the PDR §7 headers. expo-sqlite on web needs `crossOriginIsolated` (SharedArrayBuffer); with isolation on, Expo starts its DB worker from a `blob:` URL (it inherits the page CSP). No secrets: the only build env vars are the two `EXPO_PUBLIC_SUPABASE_*` values, which are public by design.
Files to touch: `vercel.json` (new), `apps/app/src/web-headers.test.ts` (new), `apps/app/metro.config.js` (dev COEP matches prod), `docs/PDR.md` (§7 web-host risk row), `docs/decisions.md`, `AGENTS.md`
Do not touch: `apps/app/app.json`, `.github/workflows/**` (Vercel's GitHub app builds each push; no secrets in Actions)
Decisions:
- COEP `require-corp` (why: `docs/decisions.md` 2026-12-09). Cost: cross-origin subresources need CORS or CORP; Open Food Facts images send `Access-Control-Allow-Origin: *`, so they load with `crossOrigin="anonymous"`. The dev server sends the same value, so dev breaks where prod would.
- pnpm comes from the root `packageManager` field via `npx` (Vercel bundles pnpm ≤ 10 and has no documented pnpm 12 support); the version stays single-sourced.
- `ignoreCommand` skips a deploy only when nothing the web build reads changed since the branch's last deployed commit (`VERCEL_GIT_PREVIOUS_SHA`). No previous SHA (a branch's or the project's first deploy) or a SHA missing from the clone (e.g. after a force-push) exits 1, which means build. Vercel fails the deploy on any exit code other than 0 or 1, so `git diff`'s 128 on a bad object is folded into 1.
- Hashed bundles and assets (`/_expo/static/*`, `/assets/*`) are `immutable` for a year; `index.html` keeps Vercel's revalidate default, so a deploy is picked up on the next load. The SPA rewrite excludes `/_expo/` and `/assets/`, so a stale bundle URL 404s instead of returning HTML.
- CSP `connect-src` is this origin + the Supabase project only. The food-search card adds whatever host it calls (or nothing, if search goes through an Edge Function on the same Supabase host).
Acceptance:
- [x] `vercel.json`: install/build/output, SPA rewrite (not for `/_expo/`, `/assets/`), ignore step; on every path CSP (`script-src 'self' 'wasm-unsafe-eval'`, no inline/eval script, `worker-src 'self' blob:`, `img-src 'self' data:`, `connect-src` self + Supabase, `object-src`/`base-uri`/`form-action`/`frame-ancestors 'none'`), COOP `same-origin`, COEP `require-corp`, CORP `same-origin`, `nosniff`, `Referrer-Policy: no-referrer`, HSTS 2 years, `Permissions-Policy` (camera self only)
- [x] Local proof: the export served with exactly these headers is `crossOriginIsolated`, opens the DB under the CSP (spike shows rows; count grows on reload), a deep link falls back to `index.html`, a missing bundle 404s, entry bundle is `immutable`; `expo start --web` is isolated with `require-corp` too. With `worker-src 'self'` alone the DB never opens (found and fixed here)
- [x] `web-headers.test.ts` pins every header value and the CSP directive list exactly (a repeated directive fails too); mutations proven: dropping `form-action`, prepending `script-src *`, HSTS 1 year, renaming `Permissions-Policy`
- [ ] Human: Vercel project created from the repo (root `./`, preset Other, build settings from `vercel.json`), both `EXPO_PUBLIC_SUPABASE_*` env vars set for Production + Preview
- [ ] This PR's Vercel preview builds green
- [ ] After merge: `curl -sI <prod URL>` shows every header; the deployed page is `crossOriginIsolated` and the spike shows rows
- [ ] `pnpm check` green
Pre-PR review (`code-review` skill, Standards + Spec sub-agents, ~127k tokens, ~2.5 min):
- Useful (Spec): the header test guarded only half the headers and a duplicate CSP directive passed it; now pinned exactly. `ignoreCommand` missed `.npmrc` and only looked at the last commit of a push. A stale bundle URL got `index.html` with a year-long `immutable`. Dev still sent `credentialless`, so dev and prod isolated differently. `img-src blob:` was unneeded. All fixed.
- Useful (Standards): test variable `all` renamed `headers`; card's COEP bullet now points at the decisions log instead of repeating it.
- Noise: the Supabase project ref repeated in config and test (one project, deliberate).
