# 015 · Web deploy on Vercel with security headers
Owner: claude   Branch: task/015-vercel-web   Depends: 013
Contract: the desktop app is the Expo web export (`expo export --platform web`, `output: single`) served by Vercel from `main`, with every response carrying the PDR §7 headers. expo-sqlite on web needs `crossOriginIsolated` (SharedArrayBuffer); with isolation on, Expo starts its DB worker from a `blob:` URL (it inherits the page CSP). No secrets: the only build env vars are the two `EXPO_PUBLIC_SUPABASE_*` values, which are public by design.
Files to touch: `vercel.json` (new), `apps/app/src/web-headers.test.ts` (new), `docs/PDR.md` (§7 web-host risk row), `docs/decisions.md`, `AGENTS.md`
Do not touch: `apps/app/app.json`, `.github/workflows/**` (Vercel's GitHub app builds each push; no secrets in Actions)
Decisions:
- COEP `require-corp`, not `credentialless`: Safari (incl. iOS 27) doesn't support `credentialless`, so it would never be isolated and the web DB would fail there. Cost: cross-origin subresources need CORS or CORP. Open Food Facts images send `Access-Control-Allow-Origin: *`, so they load with `crossOrigin="anonymous"`.
- pnpm comes from the root `packageManager` field via `npx` (Vercel bundles pnpm ≤ 10 and has no documented pnpm 12 support); the version stays single-sourced.
- `ignoreCommand` skips a deploy when the last commit touches nothing the web build reads (docs, `supabase/`, CI).
- Hashed bundles and assets (`/_expo/static/*`, `/assets/*`) are `immutable` for a year; `index.html` keeps Vercel's revalidate default, so a deploy is picked up on the next load.
- CSP `connect-src` is this origin + the Supabase project only. The food-search card adds whatever host it calls (or nothing, if search goes through an Edge Function on the same Supabase host).
Acceptance:
- [x] `vercel.json`: install/build/output, SPA rewrite, ignore step; on every path CSP (`script-src 'self' 'wasm-unsafe-eval'`, no inline/eval script, `worker-src 'self' blob:`, `connect-src` self + Supabase, `object-src`/`base-uri`/`form-action`/`frame-ancestors 'none'`), COOP `same-origin`, COEP `require-corp`, CORP `same-origin`, `nosniff`, `Referrer-Policy: no-referrer`, HSTS 2 years, `Permissions-Policy` (camera self only)
- [x] Local proof: the export served with exactly these headers is `crossOriginIsolated`, opens the DB under the CSP (spike shows rows; count grows on reload), a deep link falls back to `index.html`, entry bundle is `immutable`. With `worker-src 'self'` alone the DB never opens (found and fixed here)
- [x] `web-headers.test.ts` fails if any guarded header or CSP directive is loosened or dropped
- [ ] Human: Vercel project created from the repo (root `./`, preset Other, build settings from `vercel.json`), both `EXPO_PUBLIC_SUPABASE_*` env vars set for Production + Preview
- [ ] This PR's Vercel preview builds green
- [ ] After merge: `curl -sI <prod URL>` shows every header; the deployed page is `crossOriginIsolated` and the spike shows rows
- [ ] `pnpm check` green
