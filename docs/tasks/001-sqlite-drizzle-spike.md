# 001 · expo-sqlite + Drizzle spike (web + native)
Owner: claude   Branch: task/001-sqlite-drizzle-spike   Depends: —
Contract: none from `@liftlog/core` (DB I/O stays out of core). Use `expo-sqlite` (`openDatabaseSync`) + `drizzle-orm/expo-sqlite` (`drizzle`). Spec: [docs/PDR.md#31-stack-lazy-but-correct-choice](../PDR.md#31-stack-lazy-but-correct-choice), [docs/PDR.md#7-risks](../PDR.md#7-risks).
Files to touch:
- `apps/app/package.json`, `pnpm-lock.yaml` (add `expo-sqlite` via `npx expo install`, `drizzle-orm`)
- `apps/app/app.json` (only if the `expo-sqlite` config plugin is required)
- `apps/app/metro.config.js` (new: add `wasm` to `resolver.assetExts`; COOP `same-origin` + COEP `credentialless` headers on dev-server responses)
- `apps/app/src/db/schema.ts` (new: one Drizzle `sqliteTable`, bodyweight-like: `id` text pk, `user_id`, `kg` real, `updated_at`, `deleted_at` nullable)
- `apps/app/src/db/client.ts` (new: open DB, `CREATE TABLE IF NOT EXISTS` for that one table, export the drizzle instance; no drizzle-kit)
- `apps/app/src/app/index.tsx` (insert one row on mount, read back, render `rows: N` as plain text)
- `docs/decisions.md` (append one line)
Do not touch: `packages/core/**`, `supabase/**`, `docs/PDR.md`, `apps/app/src/app/_layout.tsx`, `AGENTS.md` (except your §1 row)
Not in scope: full schema port, sync, drizzle-kit migrations, styling, production web hosting headers.
Acceptance:
- [x] `pnpm web`: index screen renders `rows: N` with N ≥ 1; reload → N increments (data persisted across reload); no COOP/COEP or wasm errors in the browser console
- [x] Native: `npx expo export --platform ios` bundles; on device/Expo Go (human, if available) index shows `rows: N` with N ≥ 1
- [x] Row read back via Drizzle `select` matches the inserted `id` and `kg` (e.g. insert `kg: 80` → read back `80`)
- [x] `docs/decisions.md` gets one line: works on web → "expo-sqlite + Drizzle on web kept; needs COOP/COEP headers on any web host"; fails → "web falls back to IndexedDB adapter" + the failing error
- [x] Every new dependency justified in one line in the PR
- [x] `pnpm check` green
- [x] Screenshot of `pnpm web` index at 1280px showing the count (360px not required: no layout work)
