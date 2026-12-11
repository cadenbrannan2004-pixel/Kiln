# 018 · Local data layer: foods and food log
Owner: claude   Branch: task/018-food-log-data   Depends: 017 (`NewFood`)
Contract: async functions over the Drizzle db from `apps/app/src/db/client.ts`, db passed as the first argument. Every write builds the full row, parses it with the `@kiln/core` schema (`foodSchema`, `foodLogSchema`), then inserts or updates; `updated_at` = now (ISO, `Z`) on every write, ids from `crypto.randomUUID()` (if Hermes lacks it on the iOS sim, use `expo-crypto`'s `randomUUID` and justify the dep). Deletes set `deleted_at`; reads skip deleted rows except food lookups by id (history keeps a deleted food, decision 2026-12-07). Totals come from core `dailyTotals`/`remaining`/`targetsForDate`; no math here. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must), [#34-sync](../PDR.md#34-sync).
- `apps/app/src/data/rows.ts`: `newSyncFields(userId)`, `now()`
- `apps/app/src/data/foods.ts`:
  - `saveFood(db, userId, f: NewFood)` → `Food`. Same `source` + `source_id` already saved (not deleted) → return that row; this is what makes a scanned barcode work offline next time
  - `updateFood(db, id, patch)` (name, brand, serving_g, per-100 g values) and `deleteFood(db, id)`
  - `getFood(db, id)` → `Food | undefined` (deleted included, for history)
  - `findFoodBySource(db, source, sourceId)` → `Food | undefined`
  - `searchLocalFoods(db, q, limit = 20)`: case-insensitive match on name or brand; ordered by how often the food was logged in the last 30 days, then most recent log, then name
  - `recentFoods(db, limit = 10)`: distinct foods by latest non-deleted log
- `apps/app/src/data/log.ts`:
  - `logFood(db, userId, { date, slot, food_id, grams })` → `FoodLog`; `updateLog(db, id, { grams?, slot? })`; `deleteLog(db, id)`
  - `loadDay(db, date)` → `{ entries: { log, food, macros }[], totals, targets, remaining }`, where `totals` is core `dailyTotals`, `targets` is `targetsForDate` (or `undefined`), `remaining` is `remaining(totals.total, targets)` or `undefined`. Entries ordered by slot, then `updated_at`
- Tests run the real generated migration (`apps/app/drizzle/*.sql`) on Node's built-in `node:sqlite` through `drizzle-orm/sqlite-proxy` (no new dependency). If the expo (sync) and proxy (async) db types can't share one parameter type cleanly, type it as the narrowest common `BaseSQLiteDatabase` and say so in the PR.
Files to touch: `apps/app/src/data/rows.ts`, `apps/app/src/data/foods.ts`, `apps/app/src/data/log.ts`, `apps/app/src/data/test-db.ts`, `apps/app/src/data/foods.test.ts`, `apps/app/src/data/log.test.ts` (all new); `apps/app/package.json` + `pnpm-lock.yaml` only if `expo-crypto` is needed
Do not touch: `packages/core/**`, `apps/app/src/db/**`, `apps/app/drizzle/**`, `apps/app/src/app/**`, `supabase/**`
Acceptance:
- [ ] `saveFood` twice with the same OFF barcode returns the same id; a `custom` food (null `source_id`) saved twice makes two rows
- [ ] A write that breaks a bound (e.g. 120 g protein per 100 g, 0 grams logged) throws the zod error and writes nothing
- [ ] `searchLocalFoods('yog')` finds "Greek Yogurt" by name and a food whose brand matches; the food logged 3 times in the last 30 days ranks above one logged once; deleted foods are excluded
- [ ] `loadDay`: 150 g of a 200/10/20/5 food at lunch gives lunch and total 300/15/30/7.5; a deleted log and another date's log are excluded; with targets 2000/150/200/70 effective earlier, `remaining.kcal` is 1700; no targets → `targets` and `remaining` `undefined`
- [ ] `deleteLog` and `updateLog` bump `updated_at`; a deleted food's old log still shows in `loadDay`
- [ ] `pnpm check` green, including a clean `pnpm i --frozen-lockfile`
