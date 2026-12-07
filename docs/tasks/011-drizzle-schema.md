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
- [ ] `schema.test.ts` reads the Supabase migration, pulls out each `create table`'s column names, and asserts they equal the Drizzle table's (`getTableConfig`). It fails if either side adds a column without the other.
- [ ] `pnpm web` and the iOS sim both boot, run the migration, and show `rows: N` (N ≥ 1), including over an existing spike DB
- [ ] No hand-written `CREATE TABLE` left in `client.ts`
- [ ] Every new dependency justified in the PR
- [ ] `pnpm check` green; screenshot of `pnpm web` at 1280px
