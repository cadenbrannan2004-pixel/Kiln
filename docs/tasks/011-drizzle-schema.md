# 011 · Full Drizzle schema (local SQLite)
Owner: claude   Branch: task/011-drizzle-schema   Depends: 005 (both change `pnpm-lock.yaml`)
Contract: the 12 tables of `supabase/migrations/20261206000000_init.sql` as Drizzle `sqliteTable`s with the same table and column names. SQLite types: uuid/text/date/timestamptz → `text` (ISO strings), numeric → `real`, int → `integer`, boolean → `integer({ mode: 'boolean' })`. Keep `NOT NULL` and primary keys. Skip FKs, checks and RLS: zod (005) validates rows, and the server enforces the rest. Replace the spike's hand-written DDL with drizzle-kit generated migrations run by `migrate()` from `drizzle-orm/expo-sqlite/migrator` on open. Spec: [docs/PDR.md#33-data-model-v1](../PDR.md#33-data-model-v1), decisions on 2026-12-06 (expo-sqlite on web, `openDatabaseAsync`).
Files to touch:
- `apps/app/package.json`, `pnpm-lock.yaml` (devDeps `drizzle-kit`, `vitest`, plus whatever the official expo-sqlite migration setup needs to bundle `.sql`; add a `test` script)
- `apps/app/drizzle.config.ts` (new, `dialect: 'sqlite'`, `driver: 'expo'`), `apps/app/drizzle/**` (generated)
- `apps/app/metro.config.js` / `apps/app/babel.config.js` (only as the official setup requires)
- `eslint.config.js` (only to ignore generated `apps/app/drizzle/**` if it trips lint)
- `apps/app/src/db/schema.ts`, `apps/app/src/db/client.ts`
- `apps/app/src/db/schema.test.ts` (new: parity test, below)
- `apps/app/src/app/index.tsx` (only to keep the spike insert valid: `bodyweight` gains `date`)
Do not touch: `packages/core/**`, `supabase/**`, other screens
Notes: the first generated migration starts with `DROP TABLE IF EXISTS bodyweight`, because spike DBs on dev devices have the old table without `date` (spike data is disposable).
Acceptance:
- [x] `schema.test.ts` reads the Supabase migration, pulls out each `create table`'s column names, and asserts they equal the Drizzle table's (`getTableConfig`). It fails if either side adds a column without the other.
- [x] `pnpm web` and the iOS sim both boot, run the migration, and show `rows: N` (N ≥ 1), including over an existing spike DB
- [x] No hand-written `CREATE TABLE` left in `client.ts`
- [x] Every new dependency justified in the PR
- [x] `pnpm check` green; screenshot of `pnpm web` at 1280px

Pre-PR review (`code-review` skill, Standards + Spec sub-agents against `main`, ~120k tokens, ~30 s):
- Useful catch (Spec): the parity test missed `alter table ... add column`, so it didn't fully meet "fails if either side adds a column". Fixed: it now reads add-column statements, fails on `drop`/`rename column`, and accepts `if not exists`/`public.` forms (probes proved each).
- Useful catch (both axes): `toHaveLength(12)` would break on a correctly added 13th table. Now `> 0`.
- Minor: stale spike comment fixed; unrequested `db:generate` script dropped.
- Noise: both "hard violations" (Current State not updated, deps not justified) were steps due at PR time, not defects. `sync` → `syncColumns` rename skipped (matches `packages/core/src/schemas.ts`).
- Verdict: helpful for this card. It found one real test-strength gap I had only deferred with a comment. The Spec axis earned its cost; the Standards axis mostly repeated AGENTS.md and lint. Worth running on cards with parsers or non-trivial tests, not on small pure functions where tests plus Neon's review already cover it.
- Missed: the frozen-install failure (`ERR_PNPM_IGNORED_BUILDS` for esbuild from the new `drizzle-kit` dep). The review reads the diff and runs a local `pnpm check` on an already-installed tree, so it can't see install-time breakage; CI and Neon's clean install caught it. A clean `pnpm i --frozen-lockfile` belongs in pre-PR checks whenever a card adds a dependency.
