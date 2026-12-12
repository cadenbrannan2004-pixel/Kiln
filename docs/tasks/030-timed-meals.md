# 030 · Timed meals replace the four fixed slots
Owner: claude   Branch: task/030-timed-meals   Depends: 022 (Today screen, adapted here so it compiles)
Contract: a day holds any number of meals. A meal is `meal(id, user_id, date, minute_of_day 0–1439, updated_at, deleted_at)`, a local date plus a local wall-clock minute, so it stays on the day it was logged even if the device's time zone changes. `food_log.slot` becomes `food_log.meal_id`; a log's `date` equals its meal's (Postgres enforces this with a composite FK). "Meal n" is derived from the start time (ties by id), never stored, so retiming or deleting renumbers. A new meal is written with its first food, so an abandoned "Start meal" leaves no row, and a meal is soft-deleted once its last entry goes. Same data rules as 018. Spec: [docs/PDR.md#21-mvp-features-must](../PDR.md#21-mvp-features-must), [#33-data-model-v1](../PDR.md#33-data-model-v1).
- `packages/core`:
  - `mealSchema` / `Meal`; `foodLogSchema.meal_id`; `slotSchema` / `Slot` removed
  - `summarizeDay(meals, logs, foodsById, date)` → `{ total, meals: { meal, number, entries: { log, food, macros }[], subtotal }[] }`, replacing `dailyTotals`. Meals in start-time order, only those with a live log on that date; entries oldest first. A missing food or meal throws (a sync bug); a soft-deleted food still counts; logs under a deleted meal are skipped
  - `minuteOfDay(date)`, `parseClock('HH:MM')`, `formatClock(minute)` (24 h)
- `apps/app/src/data/log.ts`: `type MealTarget = { meal_id } | { date, minute_of_day }`
  - `logFood(db, userId, target, { food_id, grams })` → `{ log, meal }`
  - `updateLog(db, id, { grams?, meal_id? })`: move only to a live meal on the same date; an emptied meal is deleted
  - `deleteLog(db, id)` (deletes the meal with its last entry); `retimeMeal(db, id, minute_of_day)` → `Meal`; `deleteMeal(db, id)` (the meal and all its entries)
  - `loadDay(db, date)` → `{ meals, total, targets, remaining }`
- `apps/app/src/data/meals.ts`: `templateFromMeal(db, userId, name, mealId)` replaces `templateFromSlot`; `logMealTemplate(db, userId, templateId, target)` → `{ logs, meal }` (a template with no items throws)
- Routes for the UI: `/search?date=YYYY-MM-DD&at=HH:MM` starts a meal, `/search?meal=<id>` adds to one
- Migration: each existing (user, date, slot) group becomes one meal at breakfast 08:00, lunch 12:30, snack 15:30, dinner 18:30; a group whose logs are all deleted gets a deleted meal. Same mapping on the server and in the local SQLite migration

Files to touch: `supabase/migrations/20261211000000_timed_meals.sql` (new), `supabase/tests/{fk,bounds}_test.{sql,expected}`, `packages/core/src/{schemas,totals}.ts` + tests, `apps/app/src/db/schema.ts`, `apps/app/src/db/schema.test.ts` (the parity parser learns `drop column`), `apps/app/src/db/migrations.test.ts` (new), `apps/app/drizzle/**` (generated, then hand-edited to backfill), `apps/app/src/data/{log,meals}.ts` + tests, `apps/app/src/data/foods.test.ts`, the 022 UI kept working with meals (`apps/app/src/app/index.tsx`, `apps/app/src/components/{MealSection (was SlotSection),EntryEditModal,SaveMealModal,theme}.tsx`), `docs/PDR.md`, `docs/tasks/{024,026,027}-*.md`, `docs/decisions.md`, `AGENTS.md`
Do not touch: other migrations, `supabase/functions/**`, the Today screen's look (card 029 rebuilds it)
Acceptance:
- [x] New `meal` table: RLS on, `revoke all` from public/anon/authenticated, select/insert/update only, `own_rows` policy, sync index; the catalog guard passes
- [x] A log can't point at another user's meal or a meal on another date, and a meal with logs can't change date (fk_test); `minute_of_day` -1 and 1440 are rejected (bounds_test)
- [x] Server backfill checked on old-shape rows: one meal per (user, date, slot), all-deleted group → deleted meal, no log left without a meal
- [x] Local migration test: old slot rows → meals with UUID v4 ids, every log kept with its grams and deletion
- [x] Drizzle parity test green with `meal` and without `food_log.slot`
- [x] Core: numbering, tie-breaks, subtotals, empty and deleted meals, missing food or meal, clock parse/format; coverage stays at 100%
- [x] Data: start-with-first-food (a bad start writes nothing), add to a meal, move between meals (same date only, emptied meal deleted), delete entry and meal, retime renumbers, templates into a new or existing meal, `templateFromMeal`
- [x] Today (022) type-checks and bundles on meals: numbered sections, "Start meal", move an entry between meals, save a meal as a template. Not run by hand (sign-in needs the owner's emailed code); card 029 rebuilds this screen
- [x] `pnpm check` green
